// Bottle plan steps that drive Home, the Water tab, the next-sip widget and the bottle reminders while a bottle is
// open. Built on the bottle pace (bottlePace.ts): the same steps from the start to the finish-by time, read as
// marks on the bottle ("Drink to mark 2 by 11:30 am"). Each step's "Drank it" logs that water at once, so it counts
// toward the day total, and any water logged since the bottle was started counts toward the bottle.
// When you are more than one step behind, the steps are catch-up steps: never more than 250 ml in one step, 15 or
// 20 min apart (from the urine data, urine.ts). When they do not fit before the finish-by time, the finish moves
// later ("New finish 5:10 pm"); never bigger gulps. No steps in the last 2 hours before bedtime: when the bottle
// cannot be finished before then, the steps stop there and the card says so.
import type { AllData, Entry, Settings } from '../storage/types';
import { getTodayKey, shiftDateKey } from '../time/day';
import { extractWaterMl } from './amount';
import { hmOfMs, type BottleOpen, type ScheduleItem } from './bottle';
import { clock12, paceSteps } from './bottlePace';
import { urineNow } from './urine';

/** Never ask for more than this in one step. */
export const BOTTLE_STEP_MAX_ML = 250;
/** Catch-up steps: never closer than this (the urine rules pick 15 or 20). */
export const CATCHUP_GAP_MIN = 15;
/** Default gap between catch-up steps when there is no urine data today. */
export const CATCHUP_GAP_DEFAULT = 20;
/** No bottle steps in this last stretch before bedtime. */
export const NO_STEPS_BEFORE_BED_MS = 2 * 60 * 60000;
/** Catch-up steps are spread out, but each is at least this much. */
const MIN_STEP_ML = 50;

export interface BottleStepX {
  /** When this step should be done by (ms). */
  at: number;
  /** How much of the bottle should be drunk after this step (ml, counted from the start of the bottle). */
  level: number;
  /** This step's own amount (ml). For the first step still to do: what is left to reach its level. */
  ml: number;
  /** Mark number on the bottle (1..n) when on plan; null for catch-up steps. */
  mark: number | null;
}

export interface BottleNow {
  size: number;
  /** Water logged since the bottle was started (ml). */
  drunk: number;
  left: number;
  /** Finish-by time of the bottle (ms). */
  by: number;
  /** When the last step is (ms): the finish-by time, a later new finish, or the stop before bedtime. */
  end: number;
  /** A finish later than the finish-by time, when catching up needs more time (ms), else null. */
  newBy: number | null;
  /** Minutes between catch-up steps (15 or 20). */
  gapMin: number;
  /** No step may be after this: 2 hours before bedtime (ms). */
  cutoff: number;
  /** The bottle cannot be finished before the cutoff: this much is left out of the steps (ml), else 0. */
  short: number;
  /** More than one step behind: the steps are the spread-out catch-up ones. */
  catchUp: boolean;
  /** Steps still to do, the next first. */
  steps: BottleStepX[];
  next: BottleStepX | null;
  /** The next step's time has come. */
  due: boolean;
  /** Every mark of the plan (for the dots): level and whether it is reached. */
  marks: { level: number; at: number; reached: boolean }[];
  /** Nothing is left to drink. */
  finished: boolean;
}

/** Added today to yesterday's list: yesterday's water, not from this bottle. */
function backfilled(at: number, listKey: string, todayKey: string): boolean {
  return listKey !== todayKey && getTodayKey(new Date(at)) !== listKey;
}

/** Water entries logged since the bottle was started (today's and yesterday's day lists, by entry time). */
export function bottleDrunk(data: AllData, o: BottleOpen, nowMs: number): number {
  const key = getTodayKey(new Date(nowMs));
  let sum = 0;
  [shiftDateKey(key, -1), key].forEach((k) => {
    const list: Entry[] = Array.isArray(data[k]) ? data[k] : [];
    list.forEach((e) => {
      const at = Number(e.createdAt) || 0;
      if (e.cat === 'water' && !e.apart && at >= o.start && at <= nowMs + 60000 && !backfilled(at, k, key))
        sum += extractWaterMl(e.text) || 0;
    });
  });
  return sum;
}

/** Bedtime (ms) for the day of `nowMs`: profile bed time, 23:00 when not set. */
export function bedMsOf(settings: Settings, nowMs: number): number {
  const key = getTodayKey(new Date(nowMs));
  const bed = String((settings.profile && settings.profile.bed) || '23:00');
  const p = bed.split(':');
  let m = +p[0] * 60 + (+p[1] || 0);
  if (!(m >= 0 && m < 1440)) m = 23 * 60;
  // a bed time at or before the wake time (day sleepers, or after midnight) is the next night's
  const w = String((settings.profile && settings.profile.wake) || '07:00').split(':');
  const wake = +w[0] * 60 + (+w[1] || 0);
  if (m < 240 || m <= wake) m += 1440;
  const k = key.split('-');
  return new Date(+k[0], +k[1] - 1, +k[2], 0, 0, 0).getTime() + m * 60000;
}

function split(total: number, n: number): number[] {
  const base = Math.floor(total / n / 5) * 5;
  const extra = Math.max(0, Math.round((total - base * n) / 5));
  const out: number[] = [];
  let used = 0;
  for (let i = 0; i < n; i++) {
    const ml = i === n - 1 ? total - used : base + (i >= n - extra ? 5 : 0);
    used += ml;
    out.push(ml);
  }
  return out;
}

/**
 * Where the bottle stands now. `o` must have a finish-by time (bottlePace ensureBy).
 * On plan: the next step is the first mark above what you drank. More than one step behind: catch-up steps.
 */
export function bottleNow(
  o: BottleOpen,
  drunk: number,
  nowMs: number,
  bedMs: number,
  gapMin: number = CATCHUP_GAP_DEFAULT,
): BottleNow {
  const size = o.size || 500;
  const by = o.by as number;
  const base = paceSteps({ ...o, done: 0 });
  let lv = 0;
  const marks = base.map((s) => {
    lv += s.ml;
    return { level: lv, at: s.at, reached: drunk >= lv };
  });
  const left = Math.max(0, size - drunk);
  const cutoff = bedMs - NO_STEPS_BEFORE_BED_MS;
  const G = Math.max(CATCHUP_GAP_MIN, gapMin || CATCHUP_GAP_DEFAULT) * 60000;
  const out: BottleNow = {
    size,
    drunk,
    left,
    by,
    end: Math.min(by, cutoff),
    newBy: null,
    gapMin: G / 60000,
    cutoff,
    short: 0,
    catchUp: false,
    steps: [],
    next: null,
    due: false,
    marks,
    finished: left <= 0,
  };
  if (out.finished) return out;
  // one step's time of grace: you are behind only when a mark older than one step is still not reached
  const gap = base.length > 1 ? (by - o.start) / (base.length - 1) : 15 * 60000;
  const grace = Math.max(10 * 60000, gap);
  const behind = marks.some((m) => m.at + grace < nowMs && m.level > drunk);
  if (!behind) {
    let prev = drunk;
    marks.forEach((m, i) => {
      if (m.level <= drunk) return;
      out.steps.push({ at: m.at, level: m.level, ml: m.level - prev, mark: i + 1 });
      prev = m.level;
    });
  } else {
    out.catchUp = true;
    const minN = Math.max(1, Math.ceil(left / BOTTLE_STEP_MAX_ML));
    const span = by - nowMs;
    let n = minN;
    let times: number[];
    if (minN > 1 && (minN - 1) * G > span) {
      // not enough time before the finish-by: keep the steps small and move the finish later
      times = Array.from({ length: n }, (_, i) => nowMs + i * G);
    } else if (span < G) {
      times = [nowMs];
    } else {
      // enough time: spread it out to the finish-by, steps at least G apart and at least 50 ml
      n = Math.max(minN, Math.min(Math.floor(span / G) + 1, Math.max(minN, Math.floor(left / MIN_STEP_ML))));
      times = n > 1 ? Array.from({ length: n }, (_, i) => nowMs + (i * span) / (n - 1)) : [nowMs];
    }
    let amounts = split(left, n);
    while (amounts.some((ml) => ml > BOTTLE_STEP_MAX_ML)) {
      n++;
      amounts = split(left, n);
      times = Array.from({ length: n }, (_, i) => nowMs + i * G);
    }
    let level = drunk;
    amounts.forEach((ml, i) => {
      level += ml;
      out.steps.push({ at: Math.round(times[i] / 60000) * 60000, level, ml, mark: null });
    });
  }
  // no steps in the last 2 hours before bedtime: stop there, say what is left out
  const kept = out.steps.filter((s) => s.at <= cutoff);
  if (kept.length < out.steps.length) {
    const lastLevel = kept.length ? kept[kept.length - 1].level : drunk;
    out.short = size - lastLevel;
    out.steps = kept;
  }
  const last = out.steps[out.steps.length - 1];
  out.end = last ? Math.max(last.at, Math.min(by, cutoff)) : Math.min(by, cutoff);
  if (out.catchUp && last && last.at > by + 60000) out.newBy = last.at;
  out.next = out.steps[0] || null;
  out.due = !!out.next && out.next.at <= nowMs + 60000;
  return out;
}

/** "Drink to mark 2 by 11:30 am" on plan; "Drink 180 ml now" / "Drink 180 ml by 12:10 pm" when catching up. */
export function bottleStepText(s: BottleStepX, nowMs: number): string {
  if (s.mark !== null) return 'Drink to mark ' + s.mark + ' by ' + clock12(s.at);
  return 'Drink ' + s.ml + ' ml ' + (s.at <= nowMs + 60000 ? 'now' : 'by ' + clock12(s.at));
}

/** The line under it. */
export function bottleStepSub(b: BottleNow, s: BottleStepX): string {
  const tail = b.short
    ? ' No sips in the last 2 hours before bed, so the last one is at ' +
      clock12(b.end) +
      ' and ' +
      b.short +
      ' ml can stay in the bottle.'
    : '';
  if (b.catchUp) {
    const head =
      'Catching up: ' + b.left + ' ml left, at most ' + BOTTLE_STEP_MAX_ML + ' ml every ' + b.gapMin + ' min.';
    if (b.short) return head + tail;
    if (b.newBy) return head + ' New finish ' + clock12(b.newBy) + '.';
    return head + (tail || ' Done by ' + clock12(b.end) + '.');
  }
  return s.ml + ' ml from your ' + b.size + ' ml bottle' + (tail ? '.' + tail : '');
}

/** The small eyebrow over the step: sentence case. */
export function bottleStepLabel(b: BottleNow): string {
  return b.catchUp ? 'Catch up' : b.due ? 'Now' : 'Next';
}

/** Everything a screen needs from settings and data: null when no bottle is open (or it is older than 8 h). */
export function bottleNowFor(
  data: AllData,
  settings: Settings,
  ensured: BottleOpen | null,
  nowMs: number,
): BottleNow | null {
  if (!ensured || !ensured.by) return null;
  return bottleNow(
    ensured,
    bottleDrunk(data, ensured, nowMs),
    nowMs,
    bedMsOf(settings, nowMs),
    urineNow(data, nowMs).gapMin,
  );
}

/** The bottle "drives" Home and the widget while it is open and not finished. */
export function bottleDrives(b: BottleNow | null): b is BottleNow {
  return !!b && !b.finished && !!b.next;
}

/** The water entry that "Drank it" logs for the next step (marked as bottle water). */
export function bottleStepEntry(ml: number, nowMs: number, rand: () => number = Math.random): Entry {
  return {
    id: nowMs + '-bs' + rand().toString(36).slice(2, 5),
    text: 'water ' + ml + 'ml',
    cat: 'water',
    time: hmOfMs(nowMs),
    createdAt: nowMs,
    bottle: true,
  };
}

/** A step this close is still sent: leaving it out would take it off the phone just before it rings. */
export const ALERT_SOON_MS = 5000;
/** No catch-up alert this soon after water was logged for the bottle. */
export const AFTER_DRINK_MS = 10 * 60000;

/**
 * Reminders: one per step still to come. When you are behind, the screen says "now", but an alert needs a moment in
 * the future that does not move each time the app is opened (it would be pushed away for ever). So catch-up alerts
 * ring on a fixed clock: the bottle's start plus whole gaps of 15 or 20 min. The same when only a step whose time has
 * passed is left: it rings again at the next of those times.
 * `lastDrinkAt`: when water was last logged (ms), 0 = not known.
 */
export function bottleStepAlerts(b: BottleNow, nowMs: number, horizon: number, lastDrinkAt = 0): ScheduleItem[] {
  if (b.finished) return [];
  let steps = b.steps.filter((s) => s.at > nowMs + ALERT_SOON_MS);
  if (b.steps.length && (b.catchUp || !steps.length)) {
    const gap = b.gapMin * 60000;
    const start = b.marks.length ? b.marks[0].at : nowMs;
    const from = Math.max(nowMs + ALERT_SOON_MS, lastDrinkAt ? lastDrinkAt + AFTER_DRINK_MS : 0);
    const first = start + (Math.floor((from - start) / gap) + 1) * gap;
    steps = b.steps.map((s, i) => ({ ...s, at: first + i * gap })).filter((s) => s.at <= b.cutoff);
  }
  return steps
    .filter((s) => s.at <= horizon)
    .map((s, i) => ({
      at: s.at,
      title: 'Your water bottle',
      body: bottleAlertText(s),
      tag: 'bp' + i,
      // for the phone's "Drank it" button (logs this step) and its text
      bstep: { ml: s.ml, mark: s.mark },
    }));
}

/** When water was last logged since the bottle was started (ms), 0 = not yet. */
export function bottleLastDrink(data: AllData, o: BottleOpen, nowMs: number): number {
  const key = getTodayKey(new Date(nowMs));
  let last = 0;
  [shiftDateKey(key, -1), key].forEach((k) => {
    (Array.isArray(data[k]) ? data[k] : []).forEach((e) => {
      const at = Number(e.createdAt) || 0;
      if (e.cat === 'water' && at >= o.start && at <= nowMs && at > last && !backfilled(at, k, key)) last = at;
    });
  });
  return last;
}

/** The notification line: "Drink to mark 3 (250 ml)" or "Drink 150 ml". */
export function bottleAlertText(s: BottleStepX): string {
  return s.mark !== null ? 'Drink to mark ' + s.mark + ' (' + s.ml + ' ml)' : 'Drink ' + s.ml + ' ml';
}

/** What the phone's Next sip widget shows while a bottle drives it: [doneByMs, levelMl, mark or 0] per step. */
export interface BottleWidget {
  size: number;
  drunk: number;
  start: number;
  catchUp: boolean;
  end: number;
  steps: [number, number, number][];
}
export function bottleWidget(b: BottleNow, o: BottleOpen): BottleWidget {
  return {
    size: b.size,
    drunk: b.drunk,
    start: o.start,
    catchUp: b.catchUp,
    end: b.end,
    steps: b.steps.map((s) => [s.at, s.level, s.mark || 0]),
  };
}
