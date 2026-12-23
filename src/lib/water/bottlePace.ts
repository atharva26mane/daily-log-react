// Bottle pace: a finish-by time for the open bottle and small steps ("2 to 3 sips / 60 ml") up to it.
// Port of the old block `bottle-pace` (index.html ~12771-12883): clock, bo, sips, label, planRate,
// autoMinutes, ensure, steps, state, tick, setBy, BY, html (as a view model), alerts, homeItems.
// Pure: the old code mutated SETTINGS.bottleOpen and saved; here each change returns a new object
// that the caller stores in settings.bottleOpen and saves.
import type { Entry } from '../storage/types';
import { pad2 } from '../time/day';
import { extractWaterMl } from './amount';
import type { BottleOpen, ScheduleItem } from './bottle';

/** "9:05 am" */
export function clock12(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  const m = d.getMinutes();
  return (h % 12 || 12) + ':' + pad2(m) + ' ' + (h < 12 ? 'am' : 'pm');
}

/** An open bottle counts this long after it was started; then it is taken as forgotten. */
export const BOTTLE_OPEN_MS = 8 * 3600000;

/** The open bottle counts here only when it was started less than 8 h ago. */
export function paceOpen(bottleOpen: BottleOpen | null | undefined, nowMs: number): BottleOpen | null {
  const o = bottleOpen;
  return o && o.start && nowMs - o.start < BOTTLE_OPEN_MS ? o : null;
}

/** "1 to 2 sips" for 25 ml or less, else "N to N+1 sips" (N = ml / 30, at least 1). */
export function paceSips(ml: number): string {
  const lo = Math.max(1, Math.round(ml / 30));
  return ml <= 25 ? '1 to 2 sips' : lo + ' to ' + (lo + 1) + ' sips';
}
/** "2 to 3 sips / 60 ml" */
export function paceLabel(ml: number): string {
  return paceSips(ml) + ' / ' + ml + ' ml';
}

/** What planRate needs from the dynamic water plan (wp2), when it is on. */
export interface PaceWp2 {
  goal: number;
  drunk: number;
  stop: number;
  now: number;
}

/**
 * How fast the water plan wants water now, in ml per minute: wp2 remaining / minutes to its stop;
 * else goal left / minutes to 22:00 (minutes from midnight).
 */
export function planRate(o: {
  wp2: PaceWp2 | null;
  target: number;
  todayEntries: readonly Entry[];
  now: Date;
}): number {
  const P = o.wp2;
  if (P && P.goal && P.stop > P.now) {
    const left = P.goal - P.drunk;
    return left > 0 ? left / (P.stop - P.now) : 0;
  }
  const goal = o.target || 2500;
  let got = 0;
  o.todayEntries.forEach((e) => {
    if (e.cat === 'water') got += extractWaterMl(e.text) || 0;
  });
  const now = o.now.getHours() * 60 + o.now.getMinutes();
  // OLD-BUG: the fallback bed time is a fixed 22:00, not the profile bed time (FEATURES 40).
  const bed = 22 * 60;
  return goal > got && bed > now ? (goal - got) / (bed - now) : 0;
}

/** Size / rate rounded to 15 min, kept 45-240 (120 when there is no rate). */
export function autoMinutes(size: number, rate: number): number {
  const m = rate > 0 ? size / rate : 120;
  return Math.min(240, Math.max(45, Math.round(m / 15) * 15));
}

/** Old `ensure()`: give the bottle a finish-by time when it has none. `changed` = save settings. */
export function ensureBy(o: BottleOpen, rate: number): { o: BottleOpen; changed: boolean } {
  if (!o.by || o.by <= o.start) {
    return {
      o: { ...o, by: o.start + autoMinutes(o.size || 500, rate) * 60000, byAuto: true, done: 0 },
      changed: true,
    };
  }
  return { o, changed: false };
}

export interface PaceStep {
  i: number;
  at: number;
  ml: number;
  done: boolean;
}

/** First step at the start, last at finish-by, about every 15 min (20 when longer than 100 min), 2-16 steps. */
/** No mark on the bottle is more than this above the one before. */
export const PACE_STEP_MAX_ML = 250;

export function paceSteps(o: BottleOpen): PaceStep[] {
  const size = o.size || 500;
  const by = o.by as number;
  const span = by - o.start;
  const n = Math.max(
    2,
    Math.ceil(size / PACE_STEP_MAX_ML),
    Math.min(16, Math.round(span / 60000 / (span > 100 * 60000 ? 20 : 15)) + 1),
  );
  const base = Math.floor(size / n / 5) * 5;
  let used = 0;
  const out: PaceStep[] = [];
  for (let i = 0; i < n; i++) {
    const ml = i === n - 1 ? size - used : base;
    used += ml;
    out.push({ i, at: Math.round((o.start + (i * span) / (n - 1)) / 60000) * 60000, ml, done: i < (o.done || 0) });
  }
  return out;
}

export interface PaceState {
  o: BottleOpen;
  st: PaceStep[];
  next: PaceStep | null;
  /** Steps due now (within 1 min) and not done. */
  dueN: number;
  left: number;
  all: boolean;
}

/** `o` must already have a finish-by time (use ensureBy). */
export function paceState(o: BottleOpen, nowMs: number): PaceState {
  const st = paceSteps(o);
  const d = o.done || 0;
  const next = st[d] || null;
  const dueN = st.filter((s) => !s.done && s.at <= nowMs + 60000).length;
  const left = st.slice(d).reduce((a, s) => a + s.ml, 0);
  return { o, st, next, dueN, left, all: !next };
}

/** Done: covers every step that is due (at least one). Null when all are done already. */
export function paceTick(
  o: BottleOpen,
  nowMs: number,
): { o: BottleOpen; finished: boolean; toast: string | null } | null {
  const s = paceState(o, nowMs);
  if (s.all) return null;
  const done = Math.min(s.st.length, (o.done || 0) + Math.max(1, s.dueN));
  const finished = done >= s.st.length;
  return { o: { ...o, done }, finished, toast: finished ? 'Bottle finished. Tap Finish to log it.' : null };
}

/** "Finish in" choices. */
export const PACE_BY: readonly (readonly ['auto' | number, string])[] = [
  ['auto', 'Plan'],
  [60, '1 h'],
  [90, '1.5 h'],
  [120, '2 h'],
  [180, '3 h'],
];

/** Pick a finish-in time: Plan (automatic) or N minutes from the start, never sooner than 15 min from now. */
export function paceSetBy(o: BottleOpen, min: 'auto' | number, rate: number, nowMs: number): BottleOpen {
  const next: BottleOpen =
    min === 'auto'
      ? { ...o, by: o.start + autoMinutes(o.size || 500, rate) * 60000, byAuto: true }
      : { ...o, by: Math.max(nowMs + 15 * 60000, o.start + min * 60000), byAuto: false };
  const st = paceSteps(next);
  next.done = Math.min(next.done || 0, st.length - 1);
  return next;
}

/** Amount shown for "now": all due steps together when more than one is due. */
function dueAmount(s: PaceState): number {
  // Same as the old `slice(o.done, o.done + dueN)`: a missing `done` gives an empty slice (0 ml).
  const d = s.o.done as number;
  return s.st.slice(d, d + s.dueN).reduce((a, x) => a + x.ml, 0);
}

export interface PaceCard {
  /** Bottle picture: amount left / size (0-1). */
  frac: number;
  all: boolean;
  /** "now" / "next at 9:05 am" / "bottle plan" */
  lab: string;
  /** "2 to 3 sips / 60 ml" / "All sips done" */
  now: string;
  /** "Finish by 11:00 am · 600 ml left" or "Tap Finish above to log your 750 ml." */
  sub: string;
  due: boolean;
  doneLabel: string | null;
  dots: ('on' | 'due' | '')[];
  /** Selected "Finish in" choice ('auto' or minutes), null when all are done. */
  pick: string | null;
}

/** The pace card under the bottle strip (old html()). */
export function paceCard(s: PaceState, nowMs: number): PaceCard {
  const o = s.o;
  const size = o.size || 500;
  const span = Math.round(((o.by as number) - o.start) / 60000);
  const pick = o.byAuto ? 'auto' : String(span);
  const dots = s.st.map((x) => (x.done ? 'on' : x.at <= nowMs + 60000 ? 'due' : '') as 'on' | 'due' | '');
  if (s.all || !s.next) {
    return {
      frac: s.left / size,
      all: true,
      lab: 'bottle plan',
      now: 'All sips done',
      sub: 'Tap Finish above to log your ' + size + ' ml.',
      due: false,
      doneLabel: null,
      dots,
      pick: null,
    };
  }
  const n = s.next;
  const due = n.at <= nowMs + 60000;
  return {
    frac: s.left / size,
    all: false,
    lab: due ? 'now' : 'next at ' + clock12(n.at),
    now: paceLabel(s.dueN > 1 ? dueAmount(s) : n.ml),
    sub: 'Finish by ' + clock12(o.by as number) + ' · ' + s.left + ' ml left',
    due,
    doneLabel: 'Done: ' + paceLabel(n.ml),
    dots,
    pick,
  };
}

/** Reminder schedule: one alert per step still to come. */
export function paceAlerts(s: PaceState, nowMs: number, horizon: number): ScheduleItem[] {
  return s.st
    .filter((x) => !x.done && x.at > nowMs + 60000 && x.at <= horizon)
    .map((x) => ({
      at: x.at,
      title: 'Your water bottle',
      body: paceLabel(x.ml) + ' now. Finish by ' + clock12(s.o.by as number) + '.',
      tag: 'bp' + x.i,
    }));
}

export interface PaceHomeItem {
  kind: 'bottle';
  /** Home's minute scale: before 4 AM counts as 1440+. */
  at: number;
  ml: number;
  due: boolean;
  by: string;
  size: number;
}

/** Steps still to come for Home (Next up / Later today). Null when there is nothing. */
export function paceHomeItems(s: PaceState | null, nowMs: number): PaceHomeItem[] | null {
  if (!s || s.all) return null;
  const toM = (ms: number): number => {
    const d = new Date(ms);
    const m = d.getHours() * 60 + d.getMinutes();
    return m < 240 ? m + 1440 : m;
  };
  return s.st
    .filter((x) => !x.done)
    .map((x, k) => {
      const due = k === 0 && x.at <= nowMs + 60000;
      return {
        kind: 'bottle' as const,
        at: due ? toM(nowMs) : toM(x.at),
        ml: k === 0 && s.dueN > 1 ? dueAmount(s) : x.ml,
        due,
        by: clock12(s.o.by as number),
        size: s.o.size,
      };
    });
}
