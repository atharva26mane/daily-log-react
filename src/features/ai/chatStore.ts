// The chat on the AI page: history, busy flag, plan mode, mascot mood, the AI undo bar and
// "save water right away". Ported from the old index.html: chatHistory / chatBusy / renderChat (~4307-4600),
// card buttons (~5765-5784), aiSetMood / aiPageSync (~4475-4490), aiUndo* (~4250-4273),
// __setPlanMode (~8377), __remSkip (~8608), v3 maybeAuto / undo (~12649-12691), v2 speakNew (~12249-12256).
// The rules themselves live in src/lib/ai; this keeps the screen state and saves through the store.
import { useSyncExternalStore } from 'react';
import { toast } from '../../components/toast';
import { NO_AI_MSG, sendChat as libSendChat, YES_RE, type ChatDeps } from '../../lib/ai/chat';
import { isDeletion } from '../../lib/ai/actions';
import { addProposal, expireCards } from '../../lib/ai/proposals';
import { setCups } from '../../lib/ai/meals';
import { toTomorrow } from '../../lib/ai/context';
import { REMSUG_SKIP_KEY, remSkip, remSuggest, remSuggestMessage, type SkipMap } from '../../lib/ai/reminders';
import {
  AUTO_UNDO_TOAST,
  AUTO_WATER_DELAY_MS,
  AUTO_WATER_UNDO_MS,
  autoWaterOn,
  shouldAutoWater,
  speakText,
  SPEAK_RATE,
} from '../../lib/ai/page';
import type { AiWorld, ChatMsg, Proposal } from '../../lib/ai/types';
import { AI_UNDO_MS, undoAll, undoPush, type UndoItem } from '../../lib/ai/undo';
import { KEYS } from '../../lib/storage/keys';
import { lsJson } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import { mealPlannedHHMM, type MealLink } from '../../lib/reminders/meal';
import {
  BOTTLE_ALREADY_TOAST_TEXT,
  bottleChat,
  bottleCtx,
  bottleLog,
  bottleRestToLog,
  finishBottle,
  finishToast,
  startBottle,
} from '../../lib/water/bottle';
import { bottleDrunk } from '../../lib/water/bottleSteps';
import { summary as wpSummary } from '../../lib/waterPlan/v1/today';
import { planToday } from '../../lib/waterPlan/v2/ui';
import { activeDay, aiClient, aiWhy, applyWorld, getWorld, proposalEnv, viewingPastDay } from './world';
import { cloud } from '../../app/cloud';
import { readLook } from '../../app/body';
import { aiFriendly, aiWhyText } from '../../lib/ai/client';
import { addEntry, canEdit, makeEntry, VIEW_ONLY_MSG } from '../../lib/entries/entries';
import { getCurrentHHMM, getTodayKey, type DayKey } from '../../lib/time/day';
import { DRAFT_PREFIX } from '../../lib/storage/drafts';
import { buzz } from './fx';
import { setData, setSettings, setDataAndSettings, setPref, setPrefJson } from '../../app/actions';

type Listener = () => void;
const listeners = new Set<Listener>();
let version = 0;
function emit() {
  persist();
  version++;
  listeners.forEach((l) => l());
}

export type Mood = 'idle' | 'think' | 'happy';

interface AutoDone {
  key: string;
  id: string;
  until: number;
}

const st = {
  history: [] as ChatMsg[],
  busy: false,
  planMode: false,
  open: false,
  mood: 'idle' as Mood,
  moodSeq: 0,
  happyUntil: 0,
  addedSeen: null as number | null,
  moodTimer: 0 as ReturnType<typeof setTimeout> | 0,
  // AI undo bar (old #ai-undo)
  undoBatch: [] as UndoItem[],
  undoLabel: '',
  undoShow: false,
  undoTimer: 0 as ReturnType<typeof setTimeout> | 0,
  // living worlds: lines sent while an answer is still coming (they go one after the other)
  queue: [] as string[],
};

// ---------- the chat is kept on this phone (a draft key, so sign-out wipes it) ----------
export const HISTORY_KEY = DRAFT_PREFIX + 'chat_history';
/** Lines typed while an answer was coming, not sent yet. */
export const QUEUE_KEY = DRAFT_PREFIX + 'chat_queue';
export const HISTORY_MAX = 30;
export const CLOSED_MSG = 'The app closed before the answer came.';
let restored = false;
function restore() {
  if (restored) return;
  restored = true;
  if (st.history.length) return;
  const saved = lsJson<ChatMsg[]>(HISTORY_KEY, []);
  if (Array.isArray(saved))
    st.history = saved.filter((m) => m && typeof m.text === 'string' && (m.role === 'user' || m.role === 'model'));
  // the app was closed (or reloaded, or updated) while an answer was coming: the line that got no answer, and any
  // line waiting behind it, come back kept, to send again or save as a note. Nothing is sent by itself.
  const waiting = lsJson<string[]>(QUEUE_KEY, []);
  const lost = (Array.isArray(waiting) ? waiting : []).filter((t) => typeof t === 'string' && t.trim());
  const last = st.history[st.history.length - 1];
  if (last && last.role === 'user') keepClosed(last);
  lost.forEach((t) => {
    const u = stamp({ role: 'user', text: t });
    st.history.push(u);
    keepClosed(u);
  });
  if (lost.length) store.setLocal(QUEUE_KEY, null, { quiet: true });
}
function keepClosed(said: ChatMsg) {
  const m = stamp({ role: 'model', local: true, text: CLOSED_MSG });
  st.history.push(m);
  kept.set(m, keptLine(said.text, new Date(said.at || Date.now())));
}
function persist() {
  if (!restored) return;
  const keep = st.history.slice(-HISTORY_MAX).map((m) => ({ ...m, debug: undefined }));
  store.setLocal(HISTORY_KEY, keep.length ? JSON.stringify(keep) : null, { quiet: true });
  store.setLocal(QUEUE_KEY, st.queue.length ? JSON.stringify(st.queue) : null, { quiet: true });
}
/** Messages and cards made here (not by a chat turn) get their date and day. */
function stamp(m: ChatMsg): ChatMsg {
  m.at = m.at || Date.now(); // the date it was said
  (m.proposals || []).forEach((p) => (p.dayKey = p.dayKey || activeDay()));
  return m;
}
/** Waiting cards from another day expire. Screens may call this before they draw. */
export function expireOldCards(): number {
  restore();
  return expireCards(st.history, activeDay());
}
// each turn has a number: a stopped turn's late answer is thrown away
let turnSeq = 0;
// the water card that is about to save itself
let autoPending: (() => void) | null = null;
// signed out or another account: the chat in memory goes too
store.onChange((c) => {
  if (c.source !== 'sync' || !c.local.includes(KEYS.uid)) return;
  turnSeq++;
  st.busy = false;
  st.queue = [];
  st.history = [];
  restored = false;
  emit();
});

// save water right away (v3)
const autoDone = new WeakMap<Proposal, AutoDone>();
const autoMsgs = new WeakSet<ChatMsg>();
const handled = new WeakSet<ChatMsg>();
// read replies aloud (v2)
let spoken = -1;
// the last message sent, so a double Enter does not send it twice
export const SAME_SEND_MS = 1500;
const lastSent = { text: '', at: 0 };

export const chat = {
  subscribe(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  getVersion: () => version,
  get history() {
    restore();
    return st.history;
  },
  get busy() {
    return st.busy;
  },
  get planMode() {
    return st.planMode;
  },
  get mood() {
    return st.mood;
  },
  get moodSeq() {
    return st.moodSeq;
  },
  get happy() {
    return Date.now() < st.happyUntil;
  },
  get undo() {
    return { show: st.undoShow, label: st.undoLabel };
  },
  /** Lines waiting for the answer before them. */
  get waiting() {
    return st.queue;
  },
  /** The person's own line that got no answer (with what can be done with it). */
  keptOf: (m: ChatMsg) => kept.get(m),
  autoDoneOf: (p: Proposal) => autoDone.get(p),
  isAutoMsg: (m: ChatMsg) => autoMsgs.has(m),
};

export function useChat() {
  useSyncExternalStore(chat.subscribe, chat.getVersion);
  return chat;
}

// ---------- mood and status (old aiSetMood / aiPageSync) ----------
function addedCount(): number {
  let n = 0;
  st.history.forEach((m) =>
    (m.proposals || []).forEach((p) => {
      if (p.status === 'added') n++;
    }),
  );
  return n;
}
function setMood(m: Mood, hold?: number) {
  if (st.moodTimer) clearTimeout(st.moodTimer);
  st.mood = m;
  st.moodSeq++;
  if (hold) {
    st.happyUntil = Date.now() + hold;
    st.moodTimer = setTimeout(() => {
      sync();
      emit();
    }, hold + 20);
  }
}
/** Old aiPageSync: the mascot mood after every change. */
function sync() {
  const added = addedCount();
  if (st.addedSeen === null || added < st.addedSeen) st.addedSeen = added;
  const want: Mood = st.busy ? 'think' : 'idle';
  if (!st.busy && added > st.addedSeen) {
    st.addedSeen = added;
    setMood('happy', 1400);
  } else if (!(want === 'idle' && st.mood === 'happy' && Date.now() < st.happyUntil) && st.mood !== want) setMood(want);
}
/** Old renderChat(): redraw and sync the mascot. */
export function renderChat() {
  expireOldCards();
  sync();
  emit();
  speakNew();
}

// ---------- read aloud ----------
function speakNew() {
  const s = store.settings;
  if (!s.aiSpeak || typeof window === 'undefined' || !window.speechSynthesis) return;
  const n = st.history.length;
  const last = st.history[n - 1];
  if (spoken < 0) {
    spoken = n;
    return;
  }
  if (n > spoken && last && last.role === 'model' && last.text) {
    spoken = n;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(speakText(last.text));
      u.rate = SPEAK_RATE;
      speechSynthesis.speak(u);
    } catch {
      /* ignore */
    }
  } else if (n < spoken) spoken = n;
}
/** Start counting again (chat opened, or the switch changed). */
export function resetSpoken() {
  spoken = -1;
}

// ---------- AI undo bar (5 s) ----------
function undoClose() {
  st.undoBatch = [];
  if (st.undoTimer) clearTimeout(st.undoTimer);
  st.undoShow = false;
  emit();
}
export function aiUndoPush(p: Proposal, undo: unknown) {
  const r = undoPush(st.undoBatch, p, undo);
  if (!r) return;
  st.undoBatch = r.batch;
  st.undoLabel = r.label;
  st.undoShow = true;
  if (st.undoTimer) clearTimeout(st.undoTimer);
  st.undoTimer = setTimeout(undoClose, AI_UNDO_MS);
  emit();
}
/** Old aiUndoNow. Changes that could not be put back stay in the batch, so the 60 s window still undoes them. */
export function aiUndoNow() {
  const batch = st.undoBatch.slice();
  if (!batch.length) {
    undoClose();
    return;
  }
  const r = undoAll(batch, getWorld());
  applyWorld(r.world);
  if (r.left.length) {
    st.undoBatch = r.left;
    st.undoLabel =
      r.left.length > 1 ? r.left.length + ' changes made' : 'Done: ' + (r.left[0].p.title || r.left[0].p.text);
    st.undoShow = true;
    emit();
  } else undoClose();
  renderChat();
  if (r.toast) toast(r.toast);
}

// ---------- plan mode (old __setPlanMode) ----------
export function setPlanMode(on: boolean) {
  st.planMode = !!on;
  renderChat();
}

// ---------- open / close ----------
function skipMap(): SkipMap | null {
  return lsJson<SkipMap | null>(REMSUG_SKIP_KEY, null);
}
/** The AI page opened (old open-chat-btn listeners: render, then the habit offer when empty). */
export function chatOpened() {
  st.open = true;
  renderChat();
  try {
    const today = getTodayKey(new Date());
    if (!st.history.some((m) => !m.at || getTodayKey(new Date(m.at)) === today)) {
      const sg = remSuggest(store.data, store.settings, skipMap(), new Date());
      if (sg) {
        st.history.push(stamp(remSuggestMessage(sg)));
        renderChat();
      }
    }
  } catch {
    /* ignore */
  }
  resetSpoken();
  speakNew();
}
export function chatClosed() {
  st.open = false;
  emit();
}

/** Clear chat. While thinking, the answer on its way is dropped too. */
export function clearChat() {
  restore();
  turnSeq++;
  st.busy = false;
  st.queue = [];
  st.history = [];
  lastSent.text = '';
  renderChat();
}

// ---------- the bottle can answer first (old window.__bottleChat) ----------
function bottleAnswer(text: string): string | null {
  const now = new Date();
  const r = bottleChat(text, store.settings);
  if (!r) return null;
  if (r.act && r.act.type === 'start') {
    const s = startBottle(store.settings, now.getTime());
    setSettings({ ...store.settings, bottleOpen: s.open, bottleLast: null });
    toast(s.toast);
  } else if (r.act && r.act.type === 'finish') {
    const f = finishBottle(store.settings, now.getTime(), r.act.ml);
    if (f) {
      // water already logged since the bottle was started counts toward it (same as the Finish button)
      const open = store.settings.bottleOpen;
      const had = open && open.start ? bottleDrunk(store.data, open, now.getTime()) : 0;
      const rest = bottleRestToLog(f.total, had);
      if (!rest) {
        setSettings({ ...store.settings, bottleOpen: null });
        toast(BOTTLE_ALREADY_TOAST_TEXT);
      } else {
        const lg = bottleLog(rest, f.from, null, now);
        // a bottle that crossed 4 AM belongs to two days
        const data = { ...store.data };
        lg.days.forEach((d) => (data[d.key] = (Array.isArray(data[d.key]) ? data[d.key] : []).concat(d.entries)));
        setDataAndSettings(data, { ...store.settings, bottleOpen: null, bottleLast: lg.last });
        buzz(15);
        toast(finishToast(rest, lg.n));
      }
    }
  }
  return r.reply;
}

const clock = (m: number) =>
  String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
/** The AI's line about the water plan: the plan on Home (v2), else the older one. */
function waterSummary(ctx: Parameters<typeof wpSummary>[0]): string {
  const P = planToday(ctx);
  if (!P) return wpSummary(ctx);
  const next =
    P.status === 'done'
      ? 'Goal reached today.'
      : P.next
        ? (P.next.now ? 'Due now: ' : 'Next: ') +
          P.next.ml +
          ' ml' +
          (P.next.now ? '.' : ' at ' + clock(P.next.at) + '.')
        : '';
  return (
    'WATER PLAN (on): wake ' +
    clock(P.wake) +
    ', stop drinking ' +
    clock(P.stop) +
    ', goal ' +
    P.goal +
    ' ml, drunk ' +
    P.drunk +
    ' ml. ' +
    next +
    (P.message ? ' ' + P.message : '')
  );
}

function deps(now: Date): ChatDeps {
  const env = proposalEnv(now);
  const wctx = () => ({ data: store.data, settings: store.settings, now });
  return {
    ...env,
    client: aiClient,
    viewingPastDay: viewingPastDay(now),
    planMode: st.planMode,
    timeZone: (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone;
      } catch {
        return undefined;
      }
    })(),
    waterPlanSummary: () => waterSummary(wctx()),
    wp2Plan: () => planToday(wctx()),
    bottleCtx: () => bottleCtx(store.settings),
    bottleChat: bottleAnswer,
    refreshAccess: () => cloud.refreshAccess(false),
    aiWhy,
    online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    onThinking: () => {
      st.busy = true;
      renderChat();
    },
    onDebug: (dbg) => {
      try {
        console.debug('[ai debug]', dbg);
        setPref(KEYS.aiDebug, dbg);
      } catch {
        /* ignore */
      }
    },
    getWorld,
  };
}

/** A line that waits for the answer before it (a double Enter is not a second line). */
function enqueue(text: string) {
  if (st.queue.includes(text) || (text === lastSent.text && Date.now() - lastSent.at < SAME_SEND_MS)) return;
  st.queue.push(text);
  emit();
}
function sendNext() {
  const next = st.queue.shift();
  if (next === undefined) return;
  lastSent.text = '';
  void sendChat(next);
}

/** Old sendChat (the screen part). Returns false when it did not send now (empty, double, or waiting). */
export async function sendChat(textIn: string): Promise<boolean> {
  const text = textIn.trim();
  if (!text) return false;
  restore();
  if (st.busy) {
    enqueue(text);
    return false;
  }
  // Ask G: one send = one reply. The phone keyboard can fire Enter twice, and a tap can land while the first
  // send is still starting: the second one is dropped (busy is set at once, and the same text within 1.5 s).
  const t0 = Date.now();
  if (text === lastSent.text && t0 - lastSent.at < SAME_SEND_MS) return false;
  lastSent.text = text;
  lastSent.at = t0;
  // a water card about to save itself is saved first, so the new line cannot replace it ("yes" adds it itself)
  if (!YES_RE.test(text)) {
    maybeAuto();
    autoPending?.();
  }
  st.busy = true;
  const mine = ++turnSeq;
  const worlds = readLook() === 'worlds';
  const now = new Date();
  let turn: Awaited<ReturnType<typeof libSendChat>> | null = null;
  const start: AiWorld = getWorld();
  try {
    const base = deps(now);
    const p = libSendChat(text, st.history, start, {
      ...base,
      cancelled: () => mine !== turnSeq,
      onThinking: () => {
        if (mine === turnSeq) base.onThinking?.();
      },
    });
    // the person's line shows at once, also while the app asks whether AI is on
    if (worlds) renderChat();
    turn = await p;
  } catch (e) {
    console.error('chat failed', e);
    if (mine === turnSeq) st.history.push(stamp({ role: 'model', local: true, text: aiFriendly('other') }));
  }
  if (mine !== turnSeq) return true;
  st.history.forEach(stamp);
  st.busy = false;
  if (worlds) keepLine(text, now);
  if (turn) {
    if (turn.world !== start) applyWorld(turn.world);
    turn.toasts.forEach((t) => toast(t));
    turn.undos.forEach((u) => aiUndoPush(u.p, u.undo));
  }
  renderChat();
  sendNext();
  return true;
}

/** Stop the answer that is still coming. The line is kept. Returns false when nothing was coming. */
export function cancel(): boolean {
  if (!st.busy) return false;
  turnSeq++;
  st.busy = false;
  const said = st.history[st.history.length - 1];
  const m = stamp({ role: 'model', local: true, text: STOPPED_MSG });
  st.history.push(m);
  if (said && said.role === 'user') kept.set(m, keptLine(said.text, new Date(said.at || Date.now())));
  lastSent.text = '';
  renderChat();
  sendNext();
  return true;
}
export const STOPPED_MSG = 'Stopped. Nothing was added.';

// ---------- living worlds: a typed line is never lost ----------
interface Kept {
  text: string;
  saved: boolean;
  /** The day and time the line was sent: "Save as a note" puts it there. */
  day: DayKey;
  at: number;
}
const keptLine = (text: string, at: Date): Kept => ({ text, saved: false, day: activeDay(at), at: at.getTime() });
const kept = new WeakMap<ChatMsg, Kept>();
const FAIL_TEXTS = new Set<string>([
  NO_AI_MSG,
  aiWhyText({ ai: false }),
  aiWhyText({ ai: true }),
  aiFriendly('offline', false),
  ...['busy', 'offline', 'slow', 'shape', 'notallowed', 'auth', 'key', 'other'].map((w) => aiFriendly(w)),
]);
/** The line got no answer (AI off, no internet, too slow...): keep it with its message, to try again or save it. */
function keepLine(text: string, sent: Date) {
  const m = st.history[st.history.length - 1];
  if (m && m.role === 'model' && m.local && FAIL_TEXTS.has(m.text)) kept.set(m, keptLine(text, sent));
}
/** Send a line, or let it wait for the answer that is still coming. */
export function sendOrWait(textIn: string) {
  const text = textIn.trim();
  if (text) void sendChat(text);
}
/** "Try again" under a line that got no answer: the same line is sent once more, in its old place. */
export function retryLine(m: ChatMsg) {
  const k = kept.get(m);
  const i = st.history.indexOf(m);
  if (!k || i < 0 || st.busy) return;
  const mine = st.history[i - 1];
  const from = mine && mine.role === 'user' && mine.text === k.text ? i - 1 : i;
  st.history.splice(from, i - from + 1);
  lastSent.text = '';
  void sendChat(k.text);
}
/** "Save as a note": the line goes into the day as it is. Only once. */
export function saveLine(m: ChatMsg) {
  const k = kept.get(m);
  if (!k || k.saved) return;
  if (!canEdit(k.day)) return toast(VIEW_ONLY_MSG);
  k.saved = true;
  setData(addEntry(store.data, k.day, makeEntry(k.text, 'notes', getCurrentHHMM(new Date(k.at)), k.at)));
  buzz(10);
  toast('Saved in your day');
  emit();
}

// ---------- card buttons (old #chat-log [data-act] handler) ----------
export function cardAct(mi: number, act: 'add' | 'skip' | 'all', pi = 0) {
  const m = st.history[mi];
  if (!m || !m.proposals) return;
  if (expireOldCards()) renderChat();
  if (act === 'all') {
    let n = 0;
    m.proposals.forEach((p) => {
      // deletes are never applied by "all": each one needs its own Apply
      if (p.status !== 'pending' || isDeletion(p)) return;
      applyOne(p);
      if (p.cat !== 'action' && (p.status as Proposal['status']) === 'added') n++;
    });
    if (n) toast('Added ' + n + ' entries');
  } else {
    const pr = m.proposals[pi];
    if (!pr || pr.status !== 'pending') return;
    if (act === 'add') {
      applyOne(pr);
      if (pr.cat !== 'action' && (pr.status as Proposal['status']) === 'added') toast('Added');
    } else {
      pr.status = 'skipped';
      if (pr.cat === 'reminder') {
        const sk = remSkip(skipMap(), pr, Date.now());
        if (sk) setPrefJson(REMSUG_SKIP_KEY, sk);
      }
    }
  }
  renderChat();
}
function applyOne(p: Proposal) {
  const r = addProposal(p, getWorld(), proposalEnv(new Date()));
  applyWorld(r.world);
  if (r.toast) toast(r.toast);
  if (r.undo) aiUndoPush(p, r.undo);
}
/** Suggested reply "Skip": skip every waiting card. */
export function skipAll() {
  st.history.forEach((m, mi) =>
    (m.proposals || []).forEach((p, pi) => {
      if (p.status === 'pending') cardAct(mi, 'skip', pi);
    }),
  );
}
/** Tap a card line to fix it (old prop-edit input). */
export function editCardText(mi: number, pi: number, v: string) {
  const pr = st.history[mi] && st.history[mi].proposals && st.history[mi].proposals![pi];
  if (!pr) return;
  const t = v.trim();
  if (t) pr.text = t;
  emit();
}

/** The cups stepper on a drink card (Ask G). */
export function cardCups(mi: number, pi: number, delta: number) {
  const pr = st.history[mi] && st.history[mi].proposals && st.history[mi].proposals![pi];
  if (!pr || pr.status !== 'pending' || !pr.drink) return;
  setCups(pr, (pr.cups || 1) + delta);
  emit();
}

/** "Set for tomorrow" on a card whose time today has passed. */
export function cardTomorrow(mi: number, pi: number) {
  const m = st.history[mi];
  const pr = m && m.proposals && m.proposals[pi];
  if (!pr || pr.status !== 'pending') return;
  m.proposals![pi] = toTomorrow(pr, new Date());
  emit();
}

/** Change the meal, before / after or the gap on a meal-linked reminder card ("20 min after lunch"). */
export function editCardMeal(mi: number, pi: number, link: MealLink) {
  const pr = st.history[mi] && st.history[mi].proposals && st.history[mi].proposals![pi];
  if (!pr || pr.status !== 'pending' || !pr.meal) return;
  pr.meal = { ...link };
  pr.time = mealPlannedHHMM(link, store.settings);
  emit();
}

// ---------- save water right away (v3 maybeAuto) ----------
export function maybeAuto() {
  const H = st.history;
  const mi = H.length - 1;
  const m = H[mi];
  if (!m || handled.has(m) || m.role !== 'model' || st.busy) return;
  handled.add(m);
  const now = new Date();
  if (
    !shouldAutoWater(m, {
      autoOn: autoWaterOn(store.settings.aiAutoWater),
      chatOpen: st.open,
      pastDay: viewingPastDay(now),
      busy: st.busy,
    })
  )
    return;
  const p = (m.proposals || [])[0];
  const save = () => {
    if (autoPending !== save) return;
    autoPending = null;
    const at = st.history.indexOf(m);
    if (at < 0 || p.status !== 'pending' || st.busy) return;
    cardAct(at, 'add', 0);
    if ((p.status as Proposal['status']) !== 'added' || !p.entryId || !p.entryKey) return;
    if (!p.id) p.id = 'auto' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    autoDone.set(p, { key: p.entryKey, id: p.entryId, until: Date.now() + AUTO_WATER_UNDO_MS });
    autoMsgs.add(m);
    setTimeout(() => {
      if (st.open) renderChat();
    }, AUTO_WATER_UNDO_MS + 100);
    emit();
  };
  autoPending = save;
  setTimeout(save, AUTO_WATER_DELAY_MS);
}
/**
 * The Undo under a water card that was saved by itself. Takes the card's id. The index form (message, card)
 * is still accepted for the existing caller until it passes the id.
 */
export function autoUndo(card: string | number, pi = 0) {
  let p: Proposal | undefined;
  if (typeof card === 'string') {
    for (const m of st.history) {
      p = (m.proposals || []).find((x) => x.id === card);
      if (p) break;
    }
  } else {
    const m = st.history[card];
    p = m && m.proposals ? m.proposals[pi] : undefined;
  }
  const a = p && autoDone.get(p);
  if (!p || !a) return;
  const day = store.data[a.key];
  p.status = 'undone';
  autoDone.delete(p);
  try {
    if (Array.isArray(day)) store.commit({ data: { ...store.data, [a.key]: day.filter((x) => x.id !== a.id) } });
    toast(AUTO_UNDO_TOAST);
  } catch {
    /* ignore */
  }
  renderChat();
}

/** For tests: start again with an empty chat. */
export function _resetChat() {
  restored = false;
  turnSeq++;
  autoPending = null;
  st.history = [];
  st.queue = [];
  st.busy = false;
  st.planMode = false;
  st.open = false;
  st.mood = 'idle';
  st.happyUntil = 0;
  st.addedSeen = null;
  st.undoBatch = [];
  st.undoShow = false;
  spoken = -1;
  lastSent.text = '';
  lastSent.at = 0;
  emit();
}
