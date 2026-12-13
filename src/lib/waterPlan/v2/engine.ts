// Dynamic water plan (wp2) engine. Pure: no DOM, no storage. Times are "day minutes" (01:30 = 1530).
// Port of the old block `wp2-engine` (index.html ~10973-11148): C, CHECKIN, SIGNAL, SWEAT_NEXT2, NAMES,
// f10, r10, hm, toMin, dayMin, dayKeyOf, fill, checkinPct, freshSignals, plan.
// New in Daily Log Next: bathroom visits (urine.ts) move the next sip and nudge the goal.
import { DARK_GOAL_PCT, LATER_MIN, SOONER_MIN } from '../../water/urine';

export const C = {
  MAX_PER_HOUR: 500,
  MEAL_SLOT_CAP: 150,
  STOP_BEFORE_BED: 120,
  SLOT_MIN: 60,
  SNOOZE_MIN: 15,
  SIGNAL_TTL_MIN: 180,
  CHECKIN_CLAMP_PCT: 20,
  CATCHUP_TOLERANCE: 20,
  SIGNAL_MAX_UP: 150,
  SIGNAL_MAX_DOWN: 100,
  REMINDER_COVER_MIN: 15,
  REMINDER_COVER_PCT: 50,
} as const;

export type CheckinKey = 'sleep' | 'urine' | 'thirst' | 'activity';
/** Check-in answers -> % change of the day's goal. */
export const CHECKIN: Readonly<Record<CheckinKey, readonly number[]>> = {
  sleep: [0, 0, 5],
  urine: [-5, 0, 5, 10],
  thirst: [0, 5, 10],
  activity: [0, 5, 10],
};

export type SignalKind = 'urine' | 'lips' | 'thirst' | 'headache' | 'tired' | 'sweat';
/** Body signals -> ml added to (or taken from) the next planned sip. */
export const SIGNAL: Readonly<Record<SignalKind, readonly number[]>> = {
  urine: [-50, 0, 30, 50],
  lips: [0, 50],
  thirst: [-50, 30, 50],
  headache: [0, 50],
  tired: [0, 50],
  sweat: [0, 0, 100],
};
/** Heavy sweat also adds 50 ml to the slot after the next one. */
export const SWEAT_NEXT2: readonly number[] = [0, 0, 50];
export const NAMES: Readonly<Record<SignalKind, readonly string[]>> = {
  urine: ['whitish', 'light', 'yellow', 'dark yellow'],
  lips: ['fine', 'dry'],
  thirst: ['not thirsty', 'a little thirsty', 'very thirsty'],
  headache: ['no headache', 'a headache'],
  tired: ['not tired', 'tired'],
  sweat: ['little sweat', 'some sweat', 'heavy sweat'],
};

export function isSignalKind(k: unknown): k is SignalKind {
  return typeof k === 'string' && Object.prototype.hasOwnProperty.call(SIGNAL, k);
}

function f10(x: number): number {
  return Math.floor(x / 10 + 1e-9) * 10;
}
function r10(x: number): number {
  return Math.round(x / 10) * 10;
}
function pad(n: number): string {
  return (n < 10 ? '0' : '') + n;
}

/** Day minutes -> "HH:MM" (1530 -> "01:30"). */
// OLD-BUG: a negative minute count gives "0-1:0-30" (no wrap below 0, pad adds a 0), same as the old hm().
export function hm(m: number): string {
  m = Math.round(m) % 1440;
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
}

/** Day minutes -> "2:10 pm". */
function clock(m: number): string {
  const x = ((Math.round(m) % 1440) + 1440) % 1440;
  const h = Math.floor(x / 60);
  return (h % 12 || 12) + ':' + pad(x % 60) + ' ' + (h < 12 ? 'am' : 'pm');
}

/** "HH:MM" -> minutes; null for an hour outside 0-23. */
export function toMin(t: unknown): number | null {
  const p = String(t == null ? '' : t).split(':');
  const h = parseInt(p[0], 10);
  const m = parseInt(p[1], 10);
  if (isNaN(h) || h < 0 || h > 23) return null;
  return h * 60 + (isNaN(m) ? 0 : m);
}

/** "HH:MM" or minutes -> day minutes (before 04:00 = +1440). */
export function dayMin(t: unknown): number | null {
  const m = typeof t === 'number' ? t : toMin(t);
  return m === null ? null : m < 240 ? m + 1440 : m;
}

/** Day key of a moment: before 04:00 it is still the day before. */
export function dayKeyOf(ms: number): string {
  const d = new Date(ms - 4 * 3600000);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/**
 * Spread `need` ml over slots with limited room, in 10 ml steps, as evenly as the limits allow.
 * A full slot keeps its limit; leftover 10 ml steps go to the earliest slots.
 */
export function fill(need: number, rooms: readonly number[]): number[] {
  const n = rooms.length;
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(0);
  let units = Math.round(need / 10);
  if (units <= 0) return out;
  const rm = rooms.map((r) => Math.max(0, Math.floor(r / 10 + 1e-9)));
  let act: number[] = [];
  for (let i = 0; i < n; i++) if (rm[i] > 0) act.push(i);
  while (units > 0 && act.length) {
    const share = Math.floor(units / act.length);
    const next: number[] = [];
    if (share === 0) {
      for (let k = 0; k < act.length && units > 0; k++) {
        out[act[k]]++;
        rm[act[k]]--;
        units--;
      }
      act = act.filter((j) => rm[j] > 0);
      if (units > 0 && !act.length) break;
      continue;
    }
    let given = 0;
    act.forEach((j) => {
      const g = Math.min(share, rm[j]);
      out[j] += g;
      rm[j] -= g;
      given += g;
      if (rm[j] > 0) next.push(j);
    });
    units -= given;
    act = next;
  }
  return out.map((u) => u * 10);
}

export type Checkin = Partial<Record<CheckinKey, number>> & { [k: string]: unknown };

/** Sum of the check-in answers' %, clamped to +/-20. */
export function checkinPct(ci: Checkin | null | undefined): number {
  if (!ci) return 0;
  let s = 0;
  (Object.keys(CHECKIN) as CheckinKey[]).forEach((k) => {
    const v = ci[k];
    if (v != null && CHECKIN[k][v as number] != null) s += CHECKIN[k][v as number];
  });
  return Math.max(-C.CHECKIN_CLAMP_PCT, Math.min(C.CHECKIN_CLAMP_PCT, s));
}

export interface Signal {
  kind: string;
  v: number;
  /** day minutes here (ms in settings) */
  at: number;
}

/** Newest answer per signal that is still fresh (not in the future, not older than 180 min). */
export function freshSignals(
  sig: readonly (Signal | null | undefined)[] | null | undefined,
  now: number,
): Partial<Record<SignalKind, Signal>> {
  const by: Partial<Record<SignalKind, Signal>> = {};
  (sig || []).forEach((s) => {
    if (
      !s ||
      !isSignalKind(s.kind) ||
      SIGNAL[s.kind][s.v] == null ||
      !isFinite(s.at) ||
      s.at > now + 1 ||
      now - s.at > C.SIGNAL_TTL_MIN
    )
      return;
    const cur = by[s.kind];
    if (!cur || s.at >= cur.at) by[s.kind] = s;
  });
  return by;
}

export interface PlanInput {
  wake?: number | null;
  bed?: number | null;
  goal?: number;
  meals?: readonly unknown[];
  now: number;
  logs?: readonly ({ at: number; ml: number } | null | undefined)[];
  checkin?: Checkin | null;
  signals?: readonly Signal[] | null;
  /** Bathroom visits (urine.ts): newest colour is dark, or very light with 3+ visits in 2 h; `at` in day minutes. */
  urine?: { dark: boolean; lightFrequent: boolean; at: number; recent: number } | null;
}

export type SlotState = 'past' | 'current' | 'future';
export interface Wp2Slot {
  i: number;
  start: number;
  end: number;
  meal: boolean;
  cap: number;
  drunk: number;
  state: SlotState;
  planned: number;
  signal?: number;
}
export interface Wp2Next {
  i: number;
  at: number;
  ml: number;
  now: boolean;
}
export type Wp2Status = 'done' | 'closed' | 'before' | 'slowdown' | 'cannotCatchUp' | 'ok';

export interface Wp2PlanOn {
  on: true;
  wake: number;
  bed: number;
  stop: number;
  lastEnd: number;
  now: number;
  baseGoal: number;
  goal: number;
  goalPct: number;
  drunk: number;
  slots: Wp2Slot[];
  next: Wp2Next | null;
  planned: number;
  unmet: number;
  noCatchUp: boolean;
  slow: { until: number; ml: number } | null;
  status: Wp2Status;
  inStop: boolean;
  message: string;
  reason: string;
  /** "Moved sooner: darker urine at 2:10 pm" (urine.ts rules), '' when urine moved nothing. */
  urineWhy: string;
}
export type Wp2Plan = Wp2PlanOn | { on: false; why: 'missing' | 'same' | 'short' };

/** The plan for one day. `{on:false}` when wake/bed are missing, the same, or too close. */
export function plan(oIn: PlanInput | null | undefined): Wp2Plan {
  const o = oIn || ({ now: NaN } as PlanInput);
  const wake = o.wake;
  let bed = o.bed;
  if (typeof wake !== 'number' || typeof bed !== 'number' || isNaN(wake) || isNaN(bed))
    return { on: false, why: 'missing' };
  if (bed === wake) return { on: false, why: 'same' };
  if (bed < wake) bed += 1440;
  const stop = bed - C.STOP_BEFORE_BED;
  const N = Math.floor((stop - wake) / C.SLOT_MIN);
  if (N < 1) return { on: false, why: 'short' };
  const lastEnd = wake + N * C.SLOT_MIN;
  const now = +o.now;
  const logs = (o.logs || []).filter((l): l is { at: number; ml: number } => !!l && l.ml > 0 && isFinite(l.at));
  const drunk = logs.reduce((a, l) => a + l.ml, 0);
  const baseGoal = Math.max(500, +(o.goal as number) || 2500);
  const ur = o.urine || null;
  const pct = checkinPct(o.checkin) + (ur && ur.dark ? DARK_GOAL_PCT : 0);
  const goal = pct ? r10(baseGoal * (1 + pct / 100)) : baseGoal;

  const meals = (o.meals || []).filter((m): m is number => typeof m === 'number');
  const slots: Wp2Slot[] = [];
  let cur = -1;
  for (let i = 0; i < N; i++) {
    const st = wake + i * C.SLOT_MIN;
    const en = st + C.SLOT_MIN;
    const meal = meals.some((m) => m >= st && m < en);
    const d = logs.reduce((a, l) => a + (l.at >= st && l.at < en ? l.ml : 0), 0);
    const state: SlotState = now >= en ? 'past' : now >= st ? 'current' : 'future';
    if (state === 'current') cur = i;
    slots.push({
      i,
      start: st,
      end: en,
      meal,
      cap: meal ? C.MEAL_SLOT_CAP : C.MAX_PER_HOUR,
      drunk: d,
      state,
      planned: 0,
    });
  }
  // slow down: 500 ml or more in the last 60 minutes -> nothing is planned until that hour has passed
  const recent = logs.filter((l) => l.at > now - 60 && l.at <= now).sort((a, b) => a.at - b.at);
  const rsum = recent.reduce((a, l) => a + l.ml, 0);
  let slow: { until: number; ml: number } | null = null;
  if (rsum >= C.MAX_PER_HOUR) {
    let left = rsum;
    let t = now;
    for (let i = 0; i < recent.length && left >= C.MAX_PER_HOUR; i++) {
      left -= recent[i].ml;
      t = recent[i].at + 60;
    }
    slow = { until: t, ml: rsum };
  }
  const blocked = (s: Wp2Slot): boolean => !!slow && s.start < slow.until && s.end > now;
  const open = slots.filter((s) => s.state !== 'past');
  const fut = open.filter((s) => s.state === 'future');
  const C0 = cur >= 0 ? slots[cur] : null;

  if (C0) {
    const need0 = goal - (drunk - C0.drunk);
    const rooms0 = open.map((s) => (blocked(s) ? 0 : s === C0 ? s.cap : Math.max(0, s.cap - s.drunk)));
    const A = fill(need0, rooms0);
    C0.planned = blocked(C0) ? 0 : Math.min(f10(Math.max(0, A[0] - C0.drunk)), f10(Math.max(0, C0.cap - C0.drunk)));
    const need1 = goal - drunk - C0.planned;
    const B = fill(
      need1,
      fut.map((s) => (blocked(s) ? 0 : Math.max(0, s.cap - s.drunk))),
    );
    fut.forEach((s, j) => {
      s.planned = B[j];
    });
  } else {
    const A2 = fill(
      goal - drunk,
      fut.map((s) => (blocked(s) ? 0 : Math.max(0, s.cap - s.drunk))),
    );
    fut.forEach((s, j) => {
      s.planned = A2[j];
    });
  }
  const basePlanned = open.reduce((a, s) => a + s.planned, 0);
  const unmet = Math.max(0, goal - drunk - basePlanned);

  // body signals: plain rules that add to or take from the next sip, never beyond the hourly limit
  const fs = freshSignals(o.signals, now);
  const parts: { kind: SignalKind; v: number; ml: number }[] = [];
  let delta = 0;
  let sweatV = 0;
  (Object.keys(fs) as SignalKind[]).forEach((k) => {
    const v = (fs[k] as Signal).v;
    const ml = SIGNAL[k][v];
    if (k === 'sweat') sweatV = v;
    if (ml) {
      parts.push({ kind: k, v, ml });
      delta += ml;
    }
  });
  let applied = 0;
  let limited = false;
  let signalLine = '';
  let heldAt = 0;
  if (delta) {
    delta = Math.max(-C.SIGNAL_MAX_DOWN, Math.min(C.SIGNAL_MAX_UP, delta));
    const tgt =
      open.filter((s) => s.planned > 0)[0] ||
      (delta > 0 ? open.filter((s) => !blocked(s) && s.cap - s.drunk >= 10)[0] : null);
    if (tgt) {
      const roomT = f10(Math.max(0, tgt.cap - tgt.drunk));
      const want = tgt.planned + delta;
      const got = Math.max(0, Math.min(want, roomT));
      limited = delta > 0 && want > roomT;
      applied = got - tgt.planned;
      tgt.planned = got;
      tgt.signal = applied;
      heldAt = got;
    }
  }
  if (sweatV && SWEAT_NEXT2[sweatV]) {
    const withPlan = open.filter((s) => s.planned > 0 || s.signal);
    const t2 = withPlan[1];
    if (t2) {
      const r2 = f10(Math.max(0, t2.cap - t2.drunk));
      const g2 = Math.min(t2.planned + SWEAT_NEXT2[sweatV], r2);
      t2.signal = (t2.signal || 0) + (g2 - t2.planned);
      t2.planned = g2;
    }
  }
  if (parts.length && (applied !== 0 || limited)) {
    const ORDER: SignalKind[] = ['urine', 'lips', 'thirst', 'sweat', 'headache', 'tired'];
    parts.sort((a, b) => Math.abs(b.ml) - Math.abs(a.ml) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    const what = parts
      .slice(0, 2)
      .map((p) =>
        p.kind === 'urine'
          ? 'urine is ' + NAMES.urine[p.v]
          : p.kind === 'lips'
            ? 'lips are ' + NAMES.lips[p.v]
            : p.kind === 'sweat'
              ? NAMES.sweat[p.v]
              : NAMES[p.kind][p.v],
      )
      .join(' and ');
    signalLine =
      what.charAt(0).toUpperCase() +
      what.slice(1) +
      (applied === 0
        ? ', but the hourly limit keeps the next sip at ' + heldAt + ' ml.'
        : ', so ' +
          (applied > 0 ? '+' : '') +
          applied +
          ' ml for the next sip' +
          (limited ? ' (hourly limit reached)' : '') +
          '.');
  }
  const ciPct = pct - (ur && ur.dark ? DARK_GOAL_PCT : 0);
  const ciLine = ciPct ? 'Morning check-in: goal ' + (ciPct > 0 ? '+' : '') + ciPct + '% (' + goal + ' ml).' : '';

  const nxt = open.filter((s) => s.planned > 0)[0] || null;
  let next: Wp2Next | null = nxt
    ? {
        i: nxt.i,
        at: nxt.state === 'current' ? Math.max(nxt.start, Math.min(now, nxt.end)) : nxt.start,
        ml: nxt.planned,
        now: nxt.state === 'current',
      }
    : null;
  // urine: dark -> the next sip a little sooner; very light and frequent -> a little later (inside its own hour)
  let urineWhy = '';
  if (ur && next && !slow) {
    if (ur.dark) {
      const to = Math.max(now, next.at - SOONER_MIN);
      urineWhy = to < next.at ? 'Moved sooner: darker urine at ' + clock(ur.at) : 'Goal up a little: darker urine';
      next = { ...next, at: to, now: to <= now };
    } else if (ur.lightFrequent) {
      const to = Math.min(next.at + LATER_MIN, slots[next.i].end - 5, stop);
      if (to > next.at) {
        urineWhy = 'Spaced out: very light urine, ' + ur.recent + ' visits in 2 hours';
        next = { ...next, at: to, now: false };
      }
    }
  } else if (ur && ur.dark) urineWhy = 'Goal up a little: darker urine';
  const reason = urineWhy || signalLine || ciLine;
  const total = open.reduce((a, s) => a + s.planned, 0);
  const noCatchUp = goal - drunk - total > C.CATCHUP_TOLERANCE && drunk < goal;
  const status: Wp2Status =
    drunk >= goal
      ? 'done'
      : now >= lastEnd
        ? 'closed'
        : now < wake
          ? 'before'
          : slow
            ? 'slowdown'
            : noCatchUp
              ? 'cannotCatchUp'
              : 'ok';
  let message = '';
  if (status === 'slowdown')
    message =
      'Slow down. You drank ' +
      (slow as { ml: number }).ml +
      ' ml in the last hour.' +
      (next ? ' Next sip at ' + hm(next.at) + '.' : '');
  else if (status === 'cannotCatchUp') message = 'No need to catch up. Drink at your usual pace; more is not better.';
  else if (status === 'closed') message = 'No more planned sips today.' + (noCatchUp ? ' No need to catch up.' : '');
  else if (status === 'done') message = 'Goal reached. Nothing more planned.';
  else if (status === 'before' && next) message = 'First sip at ' + hm(next.at) + '.';
  return {
    on: true,
    wake,
    bed,
    stop,
    lastEnd,
    now,
    baseGoal,
    goal,
    goalPct: pct,
    drunk,
    slots,
    next,
    planned: total,
    unmet,
    noCatchUp,
    slow,
    status,
    inStop: now >= stop,
    message,
    reason,
    urineWhy,
  };
}
