// Dynamic water plan (wp2) - the logic of the Home plan card, the Body signals card, the morning
// check-in, the Settings switch and the reminders. Pure: callers pass the diary, settings and clock.
// Port of the old block `wp2-ui` (index.html ~11284-11551): wakeBedOk, on, mealMins, mealList, midnight,
// input, plan, timeline/upcoming/planHtml (as models), freshSig, ROWS, sigHtml (model), setSignal,
// addSignals, nativeSummary, clearSignalIfSame, saveCheckin, Q, ciDraw summary, openCheckin toast,
// maybeCheckin, drawSettings note, covered, logsMs, remindersFor, reminders.
// `input` also takes today's wake time from the morning welcome (src/lib/welcome, old PR #11).
// Signals live in settings.wp2.sig; they are NOT diary entries. Setters return a new Settings object.
import { C as PAL } from '../../../design/jsPalette';
import type { AllData, Settings, Wp2Signal } from '../../storage/types';
import { waterTargetOf } from '../../storage/store';
import { getTodayKey, shiftDateKey, type DayKey } from '../../time/day';
import { dayEntries, extractWaterMl } from '../../water/amount';
import { urineState, visitsOf } from '../../water/urine';
import type { ScheduleItem } from '../../water/bottle';
import { nowMinOf, sipText } from '../v1/util';
import { welcomePlanWake } from '../../welcome/state';
import {
  C,
  NAMES,
  SIGNAL,
  dayKeyOf,
  dayMin,
  hm,
  isSignalKind,
  plan as enginePlan,
  toMin,
  type Checkin,
  type PlanInput,
  type SignalKind,
  type Wp2Plan,
  type Wp2PlanOn,
  type Wp2Slot,
} from './engine';

export interface Wp2Ctx {
  data: AllData;
  settings: Settings;
  now: Date;
}

const MEAL_DEF = { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } as const;
const MEAL_KEYS = ['breakfast', 'lunch', 'dinner'] as const;
const MEAL_NAMES = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' } as const;

function w2(settings: Settings): NonNullable<Settings['wp2']> {
  return settings && settings.wp2 && typeof settings.wp2 === 'object' ? settings.wp2 : {};
}
function pr(settings: Settings): NonNullable<Settings['profile']> {
  return (settings && settings.profile) || {};
}

/** Wake and sleep both set and not the same. */
export function wakeBedOk(settings: Settings): boolean {
  const p = pr(settings);
  return toMin(p.wake) !== null && toMin(p.bed) !== null && p.wake !== p.bed;
}
/** The plan is on unless the switch is off (it needs wake and sleep times). */
export function wp2On(settings: Settings): boolean {
  try {
    return wakeBedOk(settings) && w2(settings).on !== false;
  } catch {
    return false;
  }
}

export function mealMins(settings: Settings): number[] {
  const mt = settings.mealTimes || {};
  return MEAL_KEYS.map((k) => dayMin(mt[k] || MEAL_DEF[k])).filter((x): x is number => x !== null);
}
export function mealList(settings: Settings): { name: string; at: number }[] {
  const mt = settings.mealTimes || {};
  const out: { name: string; at: number }[] = [];
  MEAL_KEYS.forEach((k) => {
    const at = dayMin(mt[k] || MEAL_DEF[k]);
    if (at !== null) out.push({ name: MEAL_NAMES[k], at });
  });
  return out;
}
/** Midnight (00:00) of a day key, local time, in ms. Plan minutes count from here. */
export function midnight(key: DayKey): number {
  const p = key.split('-');
  return new Date(+p[0], +p[1] - 1, +p[2], 0, 0, 0).getTime();
}

/** The urine rules' input for the engine (day minutes), or null when no visit today says anything. */
function urineInput(data: AllData, key: DayKey, now: number): PlanInput['urine'] {
  if (!isFinite(now)) return null;
  const nowMs = midnight(key) + now * 60000;
  const u = urineState(visitsOf(data, nowMs), nowMs);
  if (!u.last || (!u.dark && !u.lightFrequent)) return null;
  const d = new Date(u.last.at);
  const m = d.getHours() * 60 + d.getMinutes();
  return { dark: u.dark, lightFrequent: u.lightFrequent, at: m < 240 ? m + 1440 : m, recent: u.recent };
}

/** Engine input for a day. `noLogs` gives a clean plan (used for tomorrow). */
export function input(data: AllData, settings: Settings, key: DayKey, now: number, noLogs?: boolean): PlanInput {
  const es = noLogs ? [] : dayEntries(data, key);
  const logs = es
    .filter((e) => e && e.cat === 'water')
    .map((e) => ({ at: dayMin(e.time), ml: extractWaterMl(e.text) }))
    .filter((l): l is { at: number; ml: number } => l.at !== null && l.ml > 0);
  const w = w2(settings);
  const sig = (w.sig || [])
    .filter((s) => s && dayKeyOf(s.at) === key)
    .map((s) => {
      const d = new Date(s.at);
      const m = d.getHours() * 60 + d.getMinutes();
      return { kind: s.kind, v: s.v, at: m < 240 ? m + 1440 : m };
    });
  // today's logged wake time (morning welcome) moves the plan; skipped or not logged: the usual wake time
  const bed = dayMin(pr(settings).bed);
  const lw = welcomePlanWake(data, settings, key, bed);
  return {
    wake: lw === null ? dayMin(pr(settings).wake) : lw,
    bed,
    goal: waterTargetOf(settings),
    meals: mealMins(settings),
    now,
    logs,
    signals: noLogs ? [] : sig,
    checkin: noLogs ? null : (w.ci && (w.ci[key] as Checkin | undefined)) || null,
    urine: noLogs ? null : urineInput(data, key, now),
  };
}

/** Today's plan, or null when the plan is off. */
export function planToday(ctx: Wp2Ctx): Wp2PlanOn | null {
  if (!wp2On(ctx.settings)) return null;
  const r = enginePlan(input(ctx.data, ctx.settings, getTodayKey(ctx.now), nowMinOf(ctx.now)));
  return r.on ? r : null;
}

function capFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------- Home: plan card ----------

export type SegClass = 'done' | 'missed' | 'next' | 'plan' | 'none';
export interface TimelineSeg {
  cls: SegClass;
  meal: boolean;
  /** % from the left */
  left: number;
  /** % width (the old CSS takes 2px off) */
  width: number;
}
export interface TimelineModel {
  label: string;
  segs: TimelineSeg[];
  sleepLeft: number;
  sleepWidth: number;
  /** % from the left, or null when now is outside wake..bed */
  nowAt: number | null;
  meals: { name: string; time: string; left: number }[];
  wakeText: string;
  sleepText: string;
}

/** The "Your day" bar: one segment per hour slot, the sleep tail, a now line and the meal marks. */
export function timelineModel(P: Wp2PlanOn, settings: Settings): TimelineModel {
  const a = P.wake;
  const b = P.bed;
  const span = Math.max(60, b - a);
  const x = (m: number): number => +Math.max(0, Math.min(100, ((m - a) / span) * 100)).toFixed(2);
  const n = P.next;
  return {
    label: 'Your day from ' + hm(a) + ' to ' + hm(b) + ' with breakfast, lunch and dinner marked',
    segs: P.slots.map((sl) => ({
      cls:
        sl.state === 'past'
          ? sl.drunk > 0
            ? 'done'
            : 'missed'
          : n && n.i === sl.i
            ? 'next'
            : sl.planned > 0
              ? 'plan'
              : 'none',
      meal: sl.meal,
      left: x(sl.start),
      width: +(x(sl.end) - x(sl.start)).toFixed(2),
    })),
    sleepLeft: x(P.lastEnd),
    sleepWidth: +(100 - x(P.lastEnd)).toFixed(2),
    nowAt: P.now >= a && P.now <= b ? x(P.now) : null,
    meals: mealList(settings)
      .filter((m) => m.at >= a && m.at <= b)
      .map((m) => ({ name: m.name, time: hm(m.at), left: x(m.at) })),
    wakeText: 'Wake ' + hm(a),
    sleepText: 'Sleep ' + hm(b),
  };
}

/** Day minutes of a time in ms (00:00-03:59 count as 1440+), the plan's scale. */
function dayMinOfMs(ms: number): number {
  const d = new Date(ms);
  const m = d.getHours() * 60 + d.getMinutes();
  return m < 240 ? m + 1440 : m;
}

/** The bottle's steps for the "Your day" bar: what an open bottle shows instead of the regular plan. */
export interface BottleTlInput {
  gapMin: number;
  marks: { at: number; reached: boolean }[];
  steps: { at: number; ml: number; mark: number | null }[];
}

/** "Your day" while a bottle is open: only the bottle steps (reached marks, the next step, the steps planned). */
export function bottleTimelineModel(P: Wp2PlanOn, settings: Settings, b: BottleTlInput): TimelineModel {
  const t = timelineModel(P, settings);
  const a = P.wake;
  const span = Math.max(60, P.bed - a);
  const x = (m: number): number => +Math.max(0, Math.min(100, ((m - a) / span) * 100)).toFixed(2);
  const w = Math.max(1.2, +((Math.max(10, b.gapMin) / span) * 100 * 0.7).toFixed(2));
  const segs: TimelineSeg[] = [];
  b.marks
    .filter((m) => m.reached)
    .forEach((m) => segs.push({ cls: 'done', meal: false, left: x(dayMinOfMs(m.at)), width: w }));
  b.steps.forEach((s, i) =>
    segs.push({ cls: i === 0 ? 'next' : 'plan', meal: false, left: x(dayMinOfMs(s.at)), width: w }),
  );
  return {
    ...t,
    label: 'Your bottle steps today: ' + b.steps.length + ' to go, between ' + hm(a) + ' and ' + hm(P.bed),
    segs,
  };
}

/** The rows under the bar while a bottle is open: one per bottle step. */
export function bottleUpcomingRows(b: BottleTlInput, nowMs: number): UpcomingRow[] {
  return b.steps.slice(0, 6).map((s, i) => ({
    time: hm(dayMinOfMs(s.at)),
    ml: s.ml,
    note: s.mark !== null ? 'to mark ' + s.mark : 'catch up',
    tag: i === 0 ? (s.at <= nowMs + 60000 ? 'Now' : 'Next') : '',
    first: i === 0,
  }));
}

export interface UpcomingRow {
  time: string;
  ml: number;
  /** "a small glass · around lunch" */
  note: string;
  first: boolean;
  /** "Now", "Next" or "" */
  tag: string;
}
/** The next 3 planned slots. */
export function upcomingRows(P: Wp2PlanOn, settings: Settings): UpcomingRow[] {
  const n = P.next;
  const meals = mealList(settings);
  const mealAt = (sl: Wp2Slot): string => {
    const m = meals.filter((q) => q.at >= sl.start && q.at < sl.end)[0];
    return m ? m.name : '';
  };
  return P.slots
    .filter((sl) => sl.state !== 'past' && sl.planned > 0)
    .slice(0, 3)
    .map((sl, k) => {
      const first = k === 0 && !!n;
      const t = first && n ? n.at : sl.start;
      const ml = first && n ? n.ml : sl.planned;
      const ml2 = mealAt(sl);
      const s = sipText(ml);
      return {
        time: hm(t),
        ml,
        note: (s || '') + (ml2 ? (s ? ' · ' : '') + 'around ' + ml2.toLowerCase() : ''),
        first,
        tag: first && n ? (n.now ? 'Now' : 'Next') : '',
      };
    });
}

export const WP2_RULE =
  'A little every hour, only sips around meals, and no planned drinks in the last ' +
  C.STOP_BEFORE_BED / 60 +
  ' hours before sleep.';

export interface PlanCardModel {
  /** "1,200 / 2,500 ml" */
  total: string;
  hero:
    | { kind: 'next'; when: string; now: boolean; ml: number; cup: string; logLabel: string; logAria: string }
    | { kind: 'state'; text: string };
  message: string;
  slow: boolean;
  reason: string;
  rule: string;
}

function fmt(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** The Home plan card's words. */
export function planCardModel(P: Wp2PlanOn): PlanCardModel {
  const n = P.next;
  const cup = n ? sipText(n.ml) : '';
  return {
    total: fmt(P.drunk) + ' / ' + fmt(P.goal) + ' ml',
    hero: n
      ? {
          kind: 'next',
          when: n.now ? 'Due now' : 'Next sip at ' + hm(n.at),
          now: n.now,
          ml: n.ml,
          cup: cup ? capFirst(cup) : '',
          logLabel: 'Log ' + n.ml + ' ml',
          logAria: 'Log ' + n.ml + ' millilitres',
        }
      : {
          kind: 'state',
          text:
            P.status === 'done'
              ? 'Goal reached'
              : P.status === 'closed'
                ? 'No more sips planned today'
                : 'Nothing planned right now',
        },
    message: P.message,
    slow: P.status === 'slowdown',
    reason: P.reason,
    rule: WP2_RULE,
  };
}

// ---------- Body signals ----------

/** Today's newest answer per signal, at most 180 min old (ms based). */
export function freshSig(settings: Settings, nowMs: number): Partial<Record<SignalKind, Wp2Signal>> {
  const by: Partial<Record<SignalKind, Wp2Signal>> = {};
  const today = getTodayKey(new Date(nowMs));
  (w2(settings).sig || []).forEach((s) => {
    if (!s || !isSignalKind(s.kind)) return;
    const k = s.kind;
    const cur = by[k];
    if (nowMs - s.at <= C.SIGNAL_TTL_MIN * 60000 && dayKeyOf(s.at) === today && (!cur || s.at >= cur.at)) by[k] = s;
  });
  return by;
}

export type SigRow = readonly [SignalKind, string, (readonly string[])?];
export const ROWS: readonly SigRow[] = [
  ['thirst', 'Thirst', ['None', 'A little', 'Very']],
  ['lips', 'Lips', ['Fine', 'Dry']],
  ['urine', 'Urine colour'],
  ['sweat', 'Sweat / activity', ['Little', 'Some', 'Heavy']],
  ['headache', 'Headache', ['No', 'Yes']],
  ['tired', 'Tiredness', ['No', 'Yes']],
];
export const URINE_STEPS: readonly string[] = ['Whitish', 'Light', 'Yellow', 'Dark'];

export interface SigRowModel {
  kind: SignalKind;
  label: string;
  /** chip labels; empty for the urine slider */
  options: readonly string[];
  /** the answer that is still fresh, or null */
  cur: number | null;
  /** urine slider: value shown (1 when not answered) and its spoken text */
  slider?: { value: number; unset: boolean; valueText: string };
}
export interface SigCardModel {
  rows: SigRowModel[];
  why: string;
}
/** The Body signals card. `P` is today's plan or null when the plan is off. */
export function sigCardModel(settings: Settings, nowMs: number, P: Wp2PlanOn | null): SigCardModel {
  const f = freshSig(settings, nowMs);
  const rows = ROWS.map((r): SigRowModel => {
    const s = f[r[0]];
    const cur = s ? s.v : null;
    if (r[0] === 'urine')
      return {
        kind: r[0],
        label: r[1],
        options: [],
        cur,
        slider: {
          value: cur === null ? 1 : cur,
          unset: cur === null,
          valueText: cur === null ? 'not answered' : NAMES.urine[cur],
        },
      };
    return { kind: r[0], label: r[1], options: r[2] || [], cur };
  });
  const hasFresh = Object.keys(f).length > 0;
  return {
    rows,
    why:
      P && P.reason && hasFresh
        ? P.reason
        : P
          ? 'Tap a signal. The plan adjusts and tells you why.'
          : 'Turn on Dynamic water plan in Settings so signals change your plan.',
  };
}

const KEEP_MS = 36 * 3600000;

/** Old `setSignal`: drop the old answer for this kind and anything 36 h old, then add the new one (null clears). */
export function setSignal(settings: Settings, kind: string, v: number | null, nowMs: number): Settings {
  if (!isSignalKind(kind)) return settings;
  const w = { ...w2(settings) };
  const sig = (w.sig || []).filter((s) => s && s.kind !== kind && nowMs - s.at < KEEP_MS);
  if (v !== null) sig.push({ kind, v, at: nowMs });
  w.sig = sig;
  return { ...settings, wp2: w };
}

/**
 * Answers tapped on the phone widget while the app was closed: [[ms, kind, v], ...].
 * A newer answer made in the app wins; answers more than 1 min in the future are refused.
 */
export function addSignals(
  settings: Settings,
  list: readonly (readonly unknown[])[] | null | undefined,
  nowMs: number,
): { settings: Settings; n: number } {
  const w = { ...w2(settings) };
  let n = 0;
  (list || []).forEach((x) => {
    const at = +(x[0] as number);
    const kind = x[1];
    const v = +(x[2] as number);
    if (!(at > 0) || !isSignalKind(kind) || SIGNAL[kind][v] == null || at > nowMs + 60000) return;
    if ((w.sig || []).some((s) => s && s.kind === kind && s.at >= at)) return;
    w.sig = (w.sig || []).filter((s) => s && s.kind !== kind && nowMs - s.at < KEEP_MS);
    w.sig.push({ kind, v, at });
    n++;
  });
  return { settings: n ? { ...settings, wp2: w } : settings, n };
}

/** Tapping the chip that is already on clears it. Returns null when it was not the same answer. */
export function clearSignalIfSame(settings: Settings, kind: string, v: number, nowMs: number): Settings | null {
  if (!isSignalKind(kind)) return null;
  const c = freshSig(settings, nowMs)[kind];
  if (c && c.v === v) return setSignal(settings, kind, null, nowMs);
  return null;
}

/** What a chip tap does: clear the same answer, or set the new one. */
export function tapSignal(settings: Settings, kind: string, v: number, nowMs: number): Settings {
  return clearSignalIfSame(settings, kind, v, nowMs) || setSignal(settings, kind, v, nowMs);
}

/** Save today's check-in answers (with `at`) and keep only the newest 14 days. */
export function saveCheckin(
  settings: Settings,
  answers: Record<string, unknown>,
  todayKey: DayKey,
  nowMs: number,
): Settings {
  const w = { ...w2(settings) };
  const ci: Record<DayKey, Record<string, unknown>> = { ...(w.ci || {}) };
  ci[todayKey] = Object.assign({}, answers, { at: nowMs });
  Object.keys(ci)
    .sort()
    .slice(0, -14)
    .forEach((k) => {
      delete ci[k];
    });
  w.ci = ci;
  return { ...settings, wp2: w };
}

// ---------- morning check-in ----------

export interface CheckinQuestion {
  k: 'sleep' | 'urine' | 'thirst' | 'activity';
  q: string;
  why: string;
  /** [label, colour or sub-line] */
  o: readonly (readonly [string, string])[];
}
export const Q: readonly CheckinQuestion[] = [
  {
    k: 'sleep',
    q: 'How did you sleep?',
    why: 'Poor sleep makes you feel thirstier and more tired, so the plan adds a little water.',
    o: [
      ['Well', ''],
      ['OK', ''],
      ['Poorly', ''],
    ],
  },
  {
    k: 'urine',
    q: 'What colour was your first pee today?',
    why: 'Urine colour is the simplest sign of how hydrated you are. Darker means more water.',
    o: [
      ['Whitish', PAL.c_f7f4e3],
      ['Light', PAL.c_efe6a8],
      ['Yellow', PAL.c_e3cc55],
      ['Dark yellow', PAL.c_d2a91f],
    ],
  },
  {
    k: 'thirst',
    q: 'How thirsty are you right now?',
    why: 'Thirst shows up late. If you feel it, you are already a little low.',
    o: [
      ['Not thirsty', ''],
      ['A little thirsty', ''],
      ['Very thirsty', ''],
    ],
  },
  {
    k: 'activity',
    q: 'What is planned today?',
    why: 'Sweat takes water out, so busy or hot days need more.',
    o: [
      ['Rest day', 'Mostly sitting'],
      ['Light activity', 'Walking, chores'],
      ['Hard activity', 'Workout, heat, long walk'],
    ],
  },
];
export const CHECKIN_SUMMARY_TITLE = 'Your plan for today';
export const CHECKIN_SUMMARY_WHY = 'Why we ask: your answers set where today starts. Body signals can still adjust it.';
export const CHECKIN_OFF_TOAST = 'Turn on Dynamic water plan in Settings first';

/** "1 of 4" under the progress bar; "" on the summary. Skip button reads "Close" on the summary. */
export function checkinStepText(step: number): { step: string; skip: string; pct: number; back: boolean } {
  const n = Q.length;
  return {
    step: step < n ? step + 1 + ' of ' + n : '',
    skip: step >= n ? 'Close' : 'Skip',
    pct: Math.round((Math.min(step, n) / n) * 100),
    back: step > 0 && step < n,
  };
}

/** The summary screen: goal line and first sip line. */
export function checkinSummary(P: Wp2Plan): { goal: string; first: string } {
  if (!P.on) return { goal: '', first: '' };
  const pct = P.goalPct;
  return {
    goal:
      fmt(P.goal) +
      ' ml today' +
      (pct ? ' (' + (pct > 0 ? '+' : '') + pct + '% from your usual ' + fmt(P.baseGoal) + ')' : '') +
      '.',
    first: P.next
      ? 'First sip: ' + (P.next.now ? 'now' : hm(P.next.at)) + ', ' + P.next.ml + ' ml.'
      : 'No sips left to plan today.',
  };
}

export interface MaybeCheckinInput {
  P: Wp2PlanOn | null;
  /** the newer check-in cards (window.__checkin) handle this */
  newCheckin: boolean;
  past: boolean;
  settings: Settings;
  todayKey: DayKey;
  /** localStorage dl_wp2_ci_skip */
  skipKey: string | null;
  /** another overlay or the check-in is already open */
  overlayOpen: boolean;
}
/** Old `maybeCheckin`: open the check-in on its own once a day while the plan is running. */
export function shouldAutoCheckin(o: MaybeCheckinInput): boolean {
  if (o.newCheckin) return false;
  const P = o.P;
  if (!P || P.status === 'before' || P.status === 'closed') return false;
  if (o.past) return false;
  const ci = w2(o.settings).ci;
  if (ci && ci[o.todayKey]) return false;
  if (o.skipKey === o.todayKey) return false;
  if (o.overlayOpen) return false;
  return true;
}

// ---------- Settings ----------

export function settingsNote(ok: boolean): string {
  return ok
    ? 'Hourly sips that adjust after every drink, up to ' +
        C.MAX_PER_HOUR +
        ' ml an hour, none in the last ' +
        C.STOP_BEFORE_BED / 60 +
        ' hours before bed. Off brings back the old plan.'
    : 'Set your wake and sleep times below to turn this on.';
}
/** The times shown in Settings (meals fall back to their defaults). */
export function settingsTimes(settings: Settings): {
  wake: string;
  bed: string;
  breakfast: string;
  lunch: string;
  dinner: string;
} {
  const mt = settings.mealTimes || {};
  const p = pr(settings);
  return {
    wake: p.wake || '',
    bed: p.bed || '',
    breakfast: mt.breakfast || '08:30',
    lunch: mt.lunch || '13:00',
    dinner: mt.dinner || '20:30',
  };
}

// ---------- reminders ----------

/** Water logs of a day as [ms, ml]. */
export function logsMs(data: AllData, key: DayKey): [number, number][] {
  const base = midnight(key);
  return dayEntries(data, key)
    .filter((e) => e && e.cat === 'water')
    .map((e): [number, number] => {
      const m = dayMin(e.time);
      return [m === null ? 0 : base + m * 60000, extractWaterMl(e.text)];
    })
    .filter((l) => l[0] > 0 && l[1] > 0);
}

/** Water logged from 15 min before the slot up to now, at least half of the planned ml. */
export function covered(data: AllData, at: number, ml: number, key: DayKey, nowMs: number): boolean {
  const from = at - C.REMINDER_COVER_MIN * 60000;
  let sum = 0;
  logsMs(data, key).forEach((l) => {
    if (l[0] >= from && l[0] <= nowMs) sum += l[1];
  });
  return ml > 0 && sum * 100 >= ml * C.REMINDER_COVER_PCT;
}

export interface Wp2Reminder extends ScheduleItem {
  ml: number;
  wp2: true;
  w2: { ml: number; end: number };
}

/** One reminder per planned slot that starts more than 1 min from now and within the horizon. */
export function remindersFor(
  data: AllData,
  P: Wp2PlanOn,
  key: DayKey,
  horizon: number,
  first: boolean,
  nowMs: number,
): Wp2Reminder[] {
  const out: Wp2Reminder[] = [];
  const base = midnight(key);
  P.slots.forEach((s) => {
    if (s.state === 'past' || !(s.planned > 0)) return;
    const at = base + Math.round(s.start * 60000);
    if (at <= nowMs + 60000 || at > horizon) return;
    if (first && covered(data, at, s.planned, key, nowMs)) return; // already drunk for this slot: no reminder
    let w = sipText(s.planned);
    w = w ? capFirst(w) + '.' : '';
    out.push({
      at,
      title: 'Water: ' + s.planned + ' ml',
      body: (
        w +
        (s.meal ? ' Meal hour: sips only.' : '') +
        (first && !out.length && P.reason ? ' ' + P.reason : '')
      ).trim(),
      tag: 'water',
      ml: s.planned,
      wp2: true,
      w2: { ml: s.planned, end: base + Math.round(s.end * 60000) },
    });
  });
  return out;
}

/** Tomorrow's clean plan, made as if it were just before wake. */
function tomorrowPlan(ctx: Wp2Ctx, todayKey: DayKey): { key: DayKey; T: Wp2Plan } {
  const k2 = shiftDateKey(todayKey, 1);
  const wake = dayMin(pr(ctx.settings).wake);
  return { key: k2, T: enginePlan(input(ctx.data, ctx.settings, k2, (wake as number) - 1, true)) };
}

/** Today's reminders (skipping covered slots) plus tomorrow's, up to `horizon` ms. */
export function reminders(ctx: Wp2Ctx, horizon: number): Wp2Reminder[] {
  const P = planToday(ctx);
  if (!P) return [];
  const nowMs = ctx.now.getTime();
  const key = getTodayKey(ctx.now);
  let out = remindersFor(ctx.data, P, key, horizon, true, nowMs);
  const t = tomorrowPlan(ctx, key);
  if (t.T.on) out = out.concat(remindersFor(ctx.data, t.T, t.key, horizon, false, nowMs));
  return out;
}

export interface NativeSummary {
  pushedAt: number;
  key: DayKey;
  goal: number;
  drunk: number;
  status: string;
  message: string;
  reason: string;
  /** [startMs, endMs, ml, meal 1/0] for today's open planned slots and tomorrow's */
  slots: [number, number, number, number][];
  logs: [number, number][];
  sig: Partial<Record<SignalKind, [number, number]>>;
}
/** What the phone needs for the widgets and for checking reminders while the app is closed. */
export function nativeSummary(ctx: Wp2Ctx): NativeSummary | Record<string, never> {
  const P = planToday(ctx);
  const key = getTodayKey(ctx.now);
  if (!P) return {};
  const base = midnight(key);
  const slots: [number, number, number, number][] = P.slots
    .filter((s) => s.state !== 'past' && s.planned > 0)
    .map((s) => [base + Math.round(s.start * 60000), base + Math.round(s.end * 60000), s.planned, s.meal ? 1 : 0]);
  const t = tomorrowPlan(ctx, key);
  const b2 = midnight(t.key);
  if (t.T.on)
    t.T.slots.forEach((s) => {
      if (s.planned > 0)
        slots.push([b2 + Math.round(s.start * 60000), b2 + Math.round(s.end * 60000), s.planned, s.meal ? 1 : 0]);
    });
  const nowMs = ctx.now.getTime();
  const sig: Partial<Record<SignalKind, [number, number]>> = {};
  const f = freshSig(ctx.settings, nowMs);
  (Object.keys(f) as SignalKind[]).forEach((k) => {
    const s = f[k] as Wp2Signal;
    sig[k] = [s.v, s.at];
  });
  return {
    pushedAt: nowMs,
    key,
    goal: P.goal,
    drunk: P.drunk,
    status: P.status,
    message: P.message,
    reason: P.reason,
    slots,
    logs: logsMs(ctx.data, key),
    sig,
  };
}
