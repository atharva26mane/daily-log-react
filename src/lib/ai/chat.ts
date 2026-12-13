// One chat turn: the order of checks, the AI call, and turning the answer into cards.
// Ported from the old index.html `sendChat` (~4601-4803). The screen parts (input box, busy flag,
// render, saveData) stay with the caller; this pushes to `history` like the old chatHistory and
// returns the new world, the toasts to show and the undo steps of changes that were applied.
import { categoryState } from '../categories/categories';
import { getCurrentHHMM } from '../time/day';
import { nlpFix } from '../nlp/when';
import { checkActions, type CheckedActions } from './actions';
import { aiFriendly, CHAT_TIMEOUT_MS, type AiClient } from './client';
import { cardTimesOk, checkChatOut, type ChatOut } from './check';
import { LOGCHG_RE, localCommand } from './command';
import { fixTypos, localParse } from './local';
import { memAdd } from './memory';
import { planClean } from './plans';
import { OPEN_TARGETS, REPEAT_ENUM, TODO_WHEN_ENUM, chatRequest, type ChatPromptCtx } from './prompt';
import { addAllPending, addedToast, replacePending, type ProposalEnv } from './proposals';
import type { AiWorld, ChatMsg, Proposal } from './types';
import { aiMealLink, mealPlannedHHMM, stripMeal } from '../reminders/meal';

export const YES_RE = /^(yes|yeah|yep|ok|okay|add it|add|confirm|haan|ha)[.! ]*$/i;
export const NO_AI_MSG = 'AI is not switched on for your account yet. Ask the admin to switch it on.';
export const TIME_ASK_MSG = 'I am not sure about the time. What time should I use? For example "3:45 pm".';
export const NOT_FOUND_MSG = 'I could not find that entry today or yesterday.';
export const REFRESH_WAIT_MS = 7000;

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
}

export interface ChatTurn {
  world: AiWorld;
  toasts: string[];
  undos: { p: Proposal; undo: (w: AiWorld) => AiWorld }[];
  /** True when the AI was called (the caller showed "Thinking"). */
  calledAi: boolean;
}

const fixHHMM = (t: unknown) => (/^\d{1,2}:\d{2}$/.test(String(t || '')) ? String(t).padStart(5, '0') : '');

export async function sendChat(textIn: string, history: ChatMsg[], world: AiWorld, d: ChatDeps): Promise<ChatTurn> {
  const res: ChatTurn = { world, toasts: [], undos: [], calledAi: false };
  const text = textIn.trim();
  if (!text) return res;
  history.push({ role: 'user', text });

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
      history.push({ role: 'model', text: 'Done. Added ' + r.n + '.', debug: 'local, no AI call' });
      return res;
    }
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
  // common lines are handled here with no AI call
  const st = categoryState(res.world.settings);
  const lp = localParse(fixTypos(text), { st, settings: res.world.settings, now: d.now });
  if (lp.sure) {
    replacePending(history);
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

  res.calledAi = true;
  const req = chatRequest(history, res.world, { ...d, now: d.now, dayKey: d.dayKey });
  d.onThinking?.();
  const raw = await client.generate(req.body, CHAT_TIMEOUT_MS);
  if (d.getWorld) res.world = d.getWorld();

  let out: ChatOut | null = null;
  let parseErr = '';
  if (raw) {
    try {
      out = JSON.parse(raw) as ChatOut;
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
  if ('ask' in chk) {
    history.push({
      role: 'model',
      local: true,
      text: chk.ask,
      debug: client.routeInfo() + ' | check: ' + (chk.debug || 'asked'),
    });
    return res;
  }
  const o = out as ChatOut;
  const entries = chk.entries;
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
      repeat: (REPEAT_ENUM as readonly string[]).includes(e.repeat as string) ? (e.repeat as string) : 'daily',
      replaces: (e.replaces || '').trim(),
      remove: e.remove === true,
      day: 'today',
      status: 'pending',
    };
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
  const refused = Array.from(new Set(act.refused)).join(' ');
  if (nothing && act.refused.length) replyText = 'I did not change anything. ' + refused;
  else if (nothing && LOGCHG_RE.test(text)) replyText = NOT_FOUND_MSG;
  else if (act.refused.length) replyText = o.reply + ' (Not possible: ' + refused + ')';
  const openT =
    !(nothing && (act.refused.length || LOGCHG_RE.test(text))) &&
    (OPEN_TARGETS as readonly string[]).includes(o.open as string)
      ? (o.open as string)
      : '';
  const mem = memAdd(res.world.settings, o.remember);
  res.world = { ...res.world, settings: mem.settings };
  const noted = mem.added;
  const extra = { open: openT, noted, debug: client.routeInfo() + (act.debug ? ' |' + act.debug : '') };

  if (o.action === 'add_pending') {
    const r = addAllPending(history, res.world, penv);
    if (r.n > 0) {
      res.world = r.world;
      res.toasts.push(...r.toasts, addedToast(r.n));
      res.undos.push(...r.undos);
    }
    history.push({ role: 'model', text: o.reply, ...extra });
  } else if (
    entries.length > 0 ||
    todoProps.length > 0 ||
    remProps.length > 0 ||
    planProps.length > 0 ||
    act.cards.length > 0
  ) {
    replacePending(history);
    const entryProps: Proposal[] = entries.map((e) => ({
      text: e.text.trim(),
      cat: e.category,
      time: fixHHMM(e.time) || getCurrentHHMM(d.now),
      day: e.day === 'yesterday' ? 'yesterday' : 'today',
      status: 'pending',
    }));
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
