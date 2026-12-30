// One chat turn: the order of checks, the AI call, and turning the answer into cards.
// Ported from the old index.html `sendChat` (~4601-4803). The screen parts (input box, busy flag,
// render, saveData) stay with the caller; this pushes to `history` like the old chatHistory and
// returns the new world, the toasts to show and the undo steps of changes that were applied.
import { categoryState } from '../categories/categories';
import { getCurrentHHMM, getTodayKey } from '../time/day';
import { findTimes } from '../nlp/times';
import { nlpFix } from '../nlp/when';
import { checkActions, type CheckedActions } from './actions';
import { aiFriendly, CHAT_TIMEOUT_MS, type AiClient } from './client';
import { cardTimesOk, checkChatOut, type ChatOut } from './check';
import { LOGCHG_RE, localCommand } from './command';
import { COMPOUND_RE, DAYW_RE, fixTypos, localParse, NEG_RE, REM_LEAD, TODO_LEAD } from './local';
import { memAdd, summaryAdd } from './memory';
import { planClean } from './plans';
import { OPEN_TARGETS, REPEAT_ENUM, TODO_WHEN_ENUM, chatRequest, type ChatPromptCtx } from './prompt';
import { addAllPending, addedToast, expireCards, replacePending, type ProposalEnv } from './proposals';
import type { AiWorld, ChatMsg, Proposal } from './types';
import { aiMealLink, mealPlannedHHMM, stripMeal } from '../reminders/meal';
import { counters } from '../track/counters';
import { controlDraft } from './counterMaker';
import { CRISIS_MSG, isCrisis } from './crisis';
import { ASK_WHAT_MSG, KEPT_MSG, askedBefore, understandFix } from './fix';
import { COMPLAINT_RE, drinkOf, drinkText, looksLikeComplaint, mealParse, tagCard } from './meals';

export const YES_RE = /^(yes|yeah|yep|ok|okay|add it|add|confirm|haan|ha)[.! ]*$/i;
export const OLD_CARDS_MSG = 'Those cards are from another day, so I did not add them. Tell me again.';
export const NOT_ADDED_MSG = 'I did not add it.';
export const HELD_MSG = 'Tap Apply on the card to make that change.';
export const NO_AI_MSG = 'AI is not switched on for your account yet. Ask the admin to switch it on.';
export const TIME_ASK_MSG = 'I am not sure about the time. What time should I use? For example "3:45 pm".';
export const NOT_FOUND_MSG = 'I could not find that entry today or yesterday.';
export const REFRESH_WAIT_MS = 7000;
export const DAY_REFUSAL_MSG = 'I can only add entries for today or yesterday. Please say "today" or "yesterday".';
export { CRISIS_MSG, isCrisis };

/** Day words the log cannot hold: they would otherwise be saved as today. A bare weekday is not one ("sunday special"). */
const UNSUPPORTED_DAY_RE =
  /\b(tomorrow|tmrw|day\s+before\s+yesterday|(?:\d+|two|three|four|five|six|seven|few|couple\s+of)\s+days?\s+ago|(?:a\s+)?week\s+ago|last\s+week|(?:last|on)\s+(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?)\b/i;
/** Words that make a line a log entry (something eaten, drunk or taken). Plans, exams and to-dos have none. */
const LOG_LINE_RE =
  /\b(ate|eaten|drank|drunk|took|had|logg?(?:ed)?|(?:will|going\s+to|gonna)\s+(?:have|eat|drink))\b|\d\s*(?:ml|l|litres?|liters?|cups?|glass(?:es)?)\b/i;
/** Questions, plans, reminders, to-dos and edits may name any day: never refused here. */
const PLANNED_RE =
  /\?|^\s*(?:what|how|when|which|where|why|who|did|do|does|was|were|is|are|can|could|show|tell|find|search|plan|make|move)\b|\b(remind|reminder|to-?do|need\s+to|have\s+to|remember|forget|reschedule|postpone|every|meeting|exam|appointment)\b/i;

/** The refusal when a log line names a day other than today or yesterday; null when it is fine. */
export function dayRefusal(text: string): string | null {
  const t = String(text || '');
  if (!UNSUPPORTED_DAY_RE.test(t) || !LOG_LINE_RE.test(t)) return null;
  if (PLANNED_RE.test(t) || REM_LEAD.test(t) || TODO_LEAD.test(t)) return null;
  return DAY_REFUSAL_MSG;
}

/** Strip a leading ```json (or ```) fence and a trailing ``` fence before JSON.parse. */
export function unfence(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^```[A-Za-z]*\s*/, '')
    .replace(/\s*```$/, '')
    .trim();
}

/** Words for the held-back delete cards, for the "yes" reply. */
function heldNote(n: number): string {
  if (n <= 0) return '';
  return (
    ' ' +
    n +
    (n === 1 ? ' delete card was' : ' delete cards were') +
    ' held back. Tap Apply on the card to make that change.'
  );
}

export interface ChatDeps extends ProposalEnv, Omit<ChatPromptCtx, 'now' | 'dayKey'> {
  client: AiClient;
  /** Old window.__bottleChat: the bottle area may answer first. */
  bottleChat?: (text: string) => string | null | undefined;
  /** Old window.__refreshAccess(false): ask the server again whether AI is on. */
  refreshAccess?: () => Promise<unknown>;
  /** Old window.__aiWhy(): why AI is off for this account. */
  aiWhy?: () => string;
  /** navigator.onLine, for the error text. */
  online?: boolean;
  sleep?: (ms: number) => Promise<void>;
  /** Called right before the AI call (the screen shows "Thinking" and disables Send, old chatBusy = true). */
  onThinking?: () => void;
  /** Called with the debug text of a failed answer (old: console.debug + localStorage daily_log_ai_debug). */
  onDebug?: (dbg: string) => void;
  /**
   * The world as it is after the AI answered (the old code changed the live globals, so changes made while
   * waiting were kept). When missing, the world from the start of the turn is used.
   */
  getWorld?: () => AiWorld;
  /** The person stopped this turn: nothing more is added to the chat. */
  cancelled?: () => boolean;
}

export interface ChatTurn {
  world: AiWorld;
  toasts: string[];
  undos: { p: Proposal; undo: (w: AiWorld) => AiWorld }[];
  /** True when the AI was called (the caller showed "Thinking"). */
  calledAi: boolean;
}

const fixHHMM = (t: unknown) => (/^\d{1,2}:\d{2}$/.test(String(t || '')) ? String(t).padStart(5, '0') : '');

/** The answer to "how much water?": one water card that keeps the time of the line that was asked about. */
function waterAnswer(text: string, today: ChatMsg[], world: AiWorld, d: ChatDeps) {
  const ask = today[today.length - 2];
  const line = today[today.length - 3];
  if (!ask || ask.role !== 'model' || !/how much/i.test(ask.text) || !line || line.role !== 'user') return null;
  const was = fixTypos(line.text);
  if (!/water|paani|pani|glass|bottle|sip|drank|drink/i.test(was)) return null;
  if (COMPOUND_RE.test(was) || DAYW_RE.test(was) || NEG_RE.test(was)) return null;
  const m =
    /^\s*(?:(?:water|about|around|just)\s+)*((?:\d+(?:\.\d+)?|a|an|one|two|three|half|ek|do)\s*(?:ml|l|ltr|lit(?:er|re)s?|glass(?:es)?|cups?|katoris?|bottles?)?)(?:\s+(?:of\s+)?water)?[.!]?\s*$/i.exec(
      text,
    );
  if (!m) return null;
  const lp = localParse('water ' + m[1], { st: categoryState(world.settings), settings: world.settings, now: d.now });
  if (!lp.sure || lp.items[0].cat !== 'water') return null;
  const said = findTimes(was).filter((f) => !f.ambiguous);
  const time = said.length === 1 ? said[0].time : getCurrentHHMM(line.at ? new Date(line.at) : d.now);
  lp.items[0].time = time;
  return { items: lp.items, reply: lp.reply.replace(/\. Okay\?$/, ' at ' + time + '. Okay?') };
}

export async function sendChat(textIn: string, history: ChatMsg[], world: AiWorld, d: ChatDeps): Promise<ChatTurn> {
  const res = await runTurn(textIn, history, world, d);
  history.forEach((m) => {
    (m.proposals || []).forEach((p) => {
      if (!p.dayKey) p.dayKey = d.dayKey;
    });
  });
  return res;
}

async function runTurn(textIn: string, history: ChatMsg[], world: AiWorld, d: ChatDeps): Promise<ChatTurn> {
  const res: ChatTurn = { world, toasts: [], undos: [], calledAi: false };
  const text = textIn.trim();
  if (!text) return res;
  const expired = expireCards(history, d.dayKey);
  history.push({ role: 'user', text, at: d.now.getTime() });
  // yesterday's talk is not what "make it 2" or a repeated question is about
  const todays = () => history.filter((m) => !m.at || getTodayKey(new Date(m.at)) === getTodayKey(d.now));
  // first of all: a message about ending one's life or self-harm gets the helpline, is never saved and never
  // goes to the AI (local: true keeps it out of the AI's history too), and works with AI off
  if (isCrisis(text)) {
    history[history.length - 1].local = true;
    history.push({ role: 'model', local: true, text: CRISIS_MSG, debug: 'crisis line, nothing saved, no AI call' });
    return res;
  }

  // a wish to control a habit or an urge: answered here every time, with a counter to tap. Private, so not for the AI
  const cd = controlDraft(text);
  if (cd) {
    history[history.length - 1].local = true;
    const own = counters(res.world.settings).find((c) => c.name.toLowerCase() === cd.name.toLowerCase());
    history.push({
      role: 'model',
      local: true,
      text: own
        ? 'Good that you are working on this. You have a counter for it: "' + own.name + '". Tap it each time.'
        : 'Good that you want to work on this. A counter can help: one tap each time, with ' +
          cd.marks.map((m) => '"' + m + '"').join(' or ') +
          '.',
      count: own ? { id: own.id } : { words: text },
      debug: 'self-control line, no AI call',
    });
    return res;
  }

  // a day the log cannot hold is refused before anything is saved (yesterday still works)
  const dayNo = dayRefusal(text);
  if (dayNo) {
    history.push({
      role: 'model',
      local: true,
      text: dayNo,
      debug: 'day word other than today or yesterday, nothing saved',
    });
    return res;
  }

  if (d.bottleChat) {
    const br = d.bottleChat(text);
    if (br) {
      history.push({ role: 'model', local: true, text: br });
      return res;
    }
  }
  const penv: ProposalEnv = d;
  // "yes / ok" about cards that are waiting: add them here, no AI call
  if (YES_RE.test(text)) {
    const r = addAllPending(history, res.world, penv);
    if (r.n > 0) {
      res.world = r.world;
      res.toasts.push(...r.toasts, addedToast(r.n));
      res.undos.push(...r.undos);
      history.push({ role: 'model', text: 'Done. Added ' + r.n + '.' + heldNote(r.held), debug: 'local, no AI call' });
      return res;
    }
    if (r.held > 0) {
      res.toasts.push(...r.toasts);
      history.push({
        role: 'model',
        local: true,
        text: 'Nothing added.' + heldNote(r.held),
        debug: 'local, no AI call',
      });
      return res;
    }
    if (r.toasts.length || expired) {
      res.toasts.push(...r.toasts);
      history.push({ role: 'model', local: true, text: r.toasts.length ? NOT_ADDED_MSG : OLD_CARDS_MSG });
      return res;
    }
  }
  // Ask G: a correction or complaint about the cards just shown changes them (never a new entry)
  const fx = understandFix(text, todays(), res.world);
  if (fx) {
    res.world = fx.world;
    res.undos.push(...fx.undos);
    history.push({ role: 'model', text: fx.reply, debug: 'correction, no AI call' });
    return res;
  }
  // common change requests are handled here with no AI call
  const lcmd = localCommand(text, res.world, d);
  if (lcmd) {
    if ('cards' in lcmd) {
      replacePending(history);
      history.push({ role: 'model', text: lcmd.reply, proposals: lcmd.cards, debug: 'local command, no AI call' });
    } else history.push({ role: 'model', local: true, text: lcmd.msg, debug: 'local command, nothing changed' });
    return res;
  }
  const wa = waterAnswer(text, todays(), res.world, d);
  if (wa) {
    replacePending(history);
    history.push({ role: 'model', text: wa.reply, proposals: wa.items, debug: 'water answer, no AI call' });
    return res;
  }
  // common lines are handled here with no AI call
  const st = categoryState(res.world.settings);
  // Ask G: food and drink lines, one card per thing, meal from the user's words, drinks 1 cup unless said
  // a sentence about the app ("you are adding it as lunch") is never made into a card here
  const aboutApp = COMPLAINT_RE.test(text);
  const mp = aboutApp ? null : mealParse(fixTypos(text), st, res.world.settings, d.now);
  if (mp) {
    replacePending(history);
    history.push({ role: 'model', text: mp.reply, proposals: mp.items, debug: 'meal parser, no AI call' });
    return res;
  }
  const lp: ReturnType<typeof localParse> = aboutApp
    ? { sure: false, why: 'a sentence about the app', ask: '' }
    : localParse(fixTypos(text), { st, settings: res.world.settings, now: d.now, hasAi: d.client.hasAi() });
  if (lp.sure) {
    replacePending(history);
    lp.items.forEach((p) => tagCard(p, text, res.world.settings));
    history.push({ role: 'model', text: lp.reply, proposals: lp.items, debug: 'local parser, no AI call' });
    return res;
  }
  if (lp.ask) {
    history.push({ role: 'model', local: true, text: lp.ask, debug: 'local: ' + lp.why });
    return res;
  }

  const client = d.client;
  if (!client.hasAi() && d.refreshAccess) {
    const sleep = d.sleep || ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    await Promise.race([d.refreshAccess(), sleep(REFRESH_WAIT_MS)]);
  }
  if (!client.hasAi()) {
    const why = d.aiWhy ? d.aiWhy() : '';
    history.push({ role: 'model', local: true, text: why || NO_AI_MSG });
    return res;
  }

  if (d.cancelled?.()) return res;
  res.calledAi = true;
  const req = chatRequest(todays(), res.world, { ...d, now: d.now, dayKey: d.dayKey });
  d.onThinking?.();
  const raw = await client.generate(req.body, CHAT_TIMEOUT_MS);
  if (d.cancelled?.()) return res;
  if (d.getWorld) res.world = d.getWorld();

  let out: ChatOut | null = null;
  let parseErr = '';
  if (raw) {
    try {
      out = JSON.parse(unfence(raw)) as ChatOut;
    } catch {
      out = null;
      parseErr = 'not valid JSON: ' + String(raw).slice(0, 80);
    }
  }
  const chk = raw ? checkChatOut(out, text, st, res.world.settings) : null;
  if (!raw || !chk || 'bad' in chk) {
    // no answer at all -> the reason (busy, offline...). An answer with the wrong shape -> "Didn't get that".
    const dbg = raw
      ? parseErr || (chk && 'debug' in chk ? chk.debug : '') || 'wrong shape'
      : client.lastError || 'no answer';
    d.onDebug?.(dbg);
    history.push({
      role: 'model',
      local: true,
      text: aiFriendly(raw ? 'shape' : client.lastWhy, d.online !== false),
      debug: client.routeInfo() + ' | ' + dbg,
    });
    return res;
  }
  // what the person told us is kept even when the rest of the answer is not used
  const mem = memAdd(res.world.settings, (out as ChatOut).remember);
  res.world = { ...res.world, settings: summaryAdd(mem.settings, (out as ChatOut).summary, d.now) };
  const noted = mem.added;
  if ('ask' in chk) {
    history.push({
      role: 'model',
      local: true,
      noted,
      text: askedBefore(todays(), chk.ask) ? KEPT_MSG : chk.ask,
      debug: client.routeInfo() + ' | check: ' + (chk.debug || 'asked'),
    });
    return res;
  }
  const o = out as ChatOut;
  // Ask G: the user's own sentence about the app (a complaint, a correction) is never saved as an entry
  const said = chk.entries.filter((e) => !looksLikeComplaint(e.text, text));
  const dropped = said.length < chk.entries.length;
  const entries = said;
  const act: CheckedActions =
    o.action === 'add_pending'
      ? { cards: [], timeCards: [], refused: [] }
      : checkActions(o.actions, req.site.idMap, res.world, d);
  const remList = (Array.isArray(o.reminders) ? o.reminders : []).filter(
    (e) => e && typeof e.label === 'string' && e.label.trim(),
  );
  let remProps: Proposal[] = remList.map((e) => {
    const p: Proposal = {
      cat: 'reminder',
      text: e.label.trim().slice(0, 40),
      time: fixHHMM(e.time),
      repeat: (REPEAT_ENUM as readonly string[]).includes(e.repeat as string)
        ? (e.repeat as string)
        : e.replaces
          ? undefined
          : 'daily',
      replaces: String(e.replaces || '').trim(),
      remove: e.remove === true,
      day: 'today',
      status: 'pending',
    };
    // the built-in water reminder has a gap, not a time: take it from the words ("every 2 hours")
    if (!p.remove && /^(?:the |my )?(?:water|paani|pani)(?: reminders?)?$/i.test(p.replaces || '')) {
      const n = /\d{1,3}\s*(?:h(?:ou)?rs?|h|min(?:ute)?s?)\b/i.exec(e.label + ' ' + text);
      p.replaces = 'water';
      p.text = n ? 'water every ' + n[0] : 'water';
    }
    // linked to a meal: from the AI's fields, or from the words ("after lunch", "khane ke baad")
    const link = p.remove ? null : aiMealLink(e, text, remList.length, res.world.settings, d.now);
    if (link) {
      p.meal = link;
      p.text = (stripMeal(p.text) || p.text).slice(0, 40);
      p.time = mealPlannedHHMM(link, res.world.settings);
      if (p.repeat === 'today' || p.repeat === 'tomorrow') p.repeat = 'daily';
    }
    return p;
  });
  let todoProps: Proposal[] = (Array.isArray(o.todos) ? o.todos : [])
    .filter((e) => e && typeof e.text === 'string' && e.text.trim())
    .map((e) => ({
      cat: 'todo',
      text: e.text.trim(),
      when: (TODO_WHEN_ENUM as readonly string[]).includes(e.when as string) ? (e.when as string) : 'today',
      time: fixHHMM(e.time),
      day: 'today',
      status: 'pending',
    }));
  todoProps = todoProps.map((p) => nlpFix(p, text, todoProps.length, d.now));
  remProps = remProps.map((p) => (p.meal ? p : nlpFix(p, text, remProps.length, d.now)));
  // The cards must show the time the user said. If a card has no time, or its time does not match the
  // time in the AI's own sentence, ask the user instead of guessing.
  if (o.action !== 'add_pending') {
    // a meal-linked reminder has no clock time of its own: it follows the meal
    const clockRems = remProps.filter((p) => !p.meal);
    const noTime = clockRems.some((p) => !p.time && !p.remove);
    const cards: { time?: string; cat?: string }[] = entries.map((e) => ({ time: fixHHMM(e.time) }));
    const all = cards.concat(todoProps, clockRems, act.timeCards);
    if (noTime || !cardTimesOk(o, text, all, d.now)) {
      history.push({
        role: 'model',
        local: true,
        text: TIME_ASK_MSG,
        noted,
        debug:
          'time check failed. reply="' +
          String(o.reply).slice(0, 120) +
          '" cards=' +
          all.map((p) => p.cat + '@' + (p.time || 'none')).join(','),
      });
      return res;
    }
  }
  const planProps: Proposal[] = [];
  if (o.plan) {
    const pl = planClean(o.plan, d);
    if (pl) planProps.push({ cat: 'plan', text: pl.title, plan: pl, day: 'today', time: '', status: 'pending' });
  }
  // Nothing to show as a card: say only the plain reason (no "I will ... Okay?", no Open button).
  let replyText = o.reply;
  const nothing = !act.cards.length && !entries.length && !todoProps.length && !remProps.length && !planProps.length;
  if (nothing && dropped) {
    history.push({
      role: 'model',
      local: true,
      text: askedBefore(todays(), ASK_WHAT_MSG) ? KEPT_MSG : ASK_WHAT_MSG,
      noted,
      debug: client.routeInfo() + ' | a complaint was not saved as an entry',
    });
    return res;
  }
  // a question the AI already asked is not asked again: the default stays
  if (nothing && o.action !== 'add_pending' && /\?\s*$/.test(String(o.reply || '')) && askedBefore(todays(), o.reply)) {
    history.push({
      role: 'model',
      local: true,
      noted,
      text: KEPT_MSG,
      debug: client.routeInfo() + ' | same question again',
    });
    return res;
  }
  const refused = Array.from(new Set(act.refused)).join(' ');
  if (nothing && act.refused.length) replyText = 'I did not change anything. ' + refused;
  else if (nothing && LOGCHG_RE.test(text)) replyText = NOT_FOUND_MSG;
  else if (act.refused.length) replyText = o.reply + ' (Not possible: ' + refused + ')';
  const openT =
    !(nothing && (act.refused.length || LOGCHG_RE.test(text))) &&
    (OPEN_TARGETS as readonly string[]).includes(o.open as string)
      ? (o.open as string)
      : '';
  const extra = { open: openT, noted, debug: client.routeInfo() + (act.debug ? ' |' + act.debug : '') };

  if (o.action === 'add_pending') {
    // the AI's word is not a yes: changes and removals wait for Apply or the person's own "yes"
    const isChange = (p: Proposal) => p.cat === 'action' || !!p.remove || !!p.replaces || !!p.plan?.replaces;
    const r = addAllPending(history, res.world, penv, (p) => !isChange(p));
    res.world = r.world;
    res.toasts.push(...r.toasts);
    if (r.n > 0) res.toasts.push(addedToast(r.n));
    res.undos.push(...r.undos);
    const held = history.some((m) => (m.proposals || []).some((p) => p.status === 'pending' && isChange(p)));
    const said = held ? (r.n > 0 ? 'Added ' + r.n + '. ' : '') + HELD_MSG : o.reply;
    history.push({ role: 'model', text: said, ...extra });
  } else if (
    entries.length > 0 ||
    todoProps.length > 0 ||
    remProps.length > 0 ||
    planProps.length > 0 ||
    act.cards.length > 0
  ) {
    replacePending(history);
    const entryProps: Proposal[] = entries.map((e) =>
      tagCard(
        {
          text: e.text.trim(),
          cat: e.category,
          time: fixHHMM(e.time) || getCurrentHHMM(d.now),
          day: e.day === 'yesterday' ? 'yesterday' : 'today',
          status: 'pending',
        },
        text,
        res.world.settings,
      ),
    );
    // every drink the user named becomes a card (1 cup), even when the AI left it out to ask
    if (entryProps.length) missingDrinks(text, entryProps).forEach((p) => entryProps.push(p));
    history.push({
      role: 'model',
      text: replyText,
      proposals: entryProps.concat(todoProps, remProps, planProps, act.cards),
      open: openT,
      noted,
      debug: client.routeInfo(),
    });
  } else {
    history.push({ role: 'model', text: replyText, ...extra });
  }
  return res;
}

/** Caffeine drinks the user named that no card has yet: a 1 cup card each, at the time of the other cards. */
export function missingDrinks(text: string, cards: readonly Proposal[]): Proposal[] {
  const out: Proposal[] = [];
  const parts = String(text || '').split(/\s*(?:,|&|\+|;|\band\b|\balso\b|\baur\b|\bplus\b)\s*/i);
  const have = cards.map((p) => (p.drink || p.text).toLowerCase());
  parts.forEach((part) => {
    const m =
      /\b((?:adrak|masala|kadak|cutting|ginger|elaichi|black|filter|cold|hot|iced|green)?\s*(?:chai|coffee|tea|latte|cappuccino|espresso))\b/i.exec(
        part,
      );
    if (!m) return;
    const d = drinkOf(m[1].trim());
    if (!d || have.some((h) => h.includes(d.name.toLowerCase()))) return;
    const t = cards[0];
    out.push({
      cat: 'food',
      text: drinkText(d.name, 1),
      time: t.time,
      day: t.day,
      status: 'pending',
      drink: d.name,
      caf: d.caf,
      cups: 1,
    });
    have.push(d.name.toLowerCase());
  });
  return out;
}
