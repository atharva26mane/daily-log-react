// Bottle plan steps that drive Home, the Water tab, the next-sip widget and the bottle reminders while a bottle is
// open. Built on the bottle pace (bottlePace.ts): the same steps from the start to the finish-by time, read as
// marks on the bottle ("Drink to mark 2 by 11:30 am"). Each step's "Drank it" logs that water at once, so it counts
// toward the day total, and any water logged since the bottle was started counts toward the bottle.
// When you are more than one step behind, the water still left is spread evenly over the time left (up to the
// finish-by time, or bedtime when that is sooner), never more than 500 ml in one step.
import type { AllData, Entry, Settings } from '../storage/types';
import { getTodayKey, shiftDateKey, type DayKey } from '../time/day';
import { extractWaterMl } from './amount';
import { hmOfMs, type BottleOpen, type ScheduleItem } from './bottle';
import { clock12, paceSteps } from './bottlePace';

/** Never ask for more than this in one step. */
export const BOTTLE_STEP_MAX_ML = 500;
/** Catch-up steps when the time is already up: this far apart. */
export const CATCHUP_GAP_MIN = 15;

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
  /** When the remaining water is spread to: finish-by, or bedtime when that is sooner (ms). */
  end: number;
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

/** Water entries logged since the bottle was started (today's and yesterday's day lists, by entry time). */
export function bottleDrunk(data: AllData, o: BottleOpen, nowMs: number): number {
  const key = getTodayKey(new Date(nowMs));
  let sum = 0;
  [shiftDateKey(key, -1), key].forEach((k) => {
    const list: Entry[] = Array.isArray(data[k]) ? data[k] : [];
    list.forEach((e) => {
      const at = Number(e.createdAt) || 0;
      if (e.cat === 'water' && at >= o.start && at <= nowMs + 60000) sum += extractWaterMl(e.text) || 0;
    });
  });
  return sum;
}

/** Bedtime (ms) for the day of `nowMs`: profile bed time, 23:00 when not set; times before 4 AM are the next night. */
export function bedMsOf(settings: Settings, nowMs: number): number {
  const key = getTodayKey(new Date(nowMs));
  const bed = String((settings.profile && settings.profile.bed) || '23:00');
  const p = bed.split(':');
  let m = +p[0] * 60 + (+p[1] || 0);
  if (!(m >= 0 && m < 1440)) m = 23 * 60;
  if (m < 240) m += 1440;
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
export function bottleNow(o: BottleOpen, drunk: number, nowMs: number, bedMs: number): BottleNow {
  const size = o.size || 500;
  const by = o.by as number;
  const base = paceSteps({ ...o, done: 0 });
  let lv = 0;
  const marks = base.map((s) => {
    lv += s.ml;
    return { level: lv, at: s.at, reached: drunk >= lv };
  });
  const left = Math.max(0, size - drunk);
  const end = Math.min(by, bedMs);
  const out: BottleNow = {
    size,
    drunk,
    left,
    by,
    end,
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
    const span = end - nowMs;
    let n: number;
    let times: number[];
    if (span < CATCHUP_GAP_MIN * 60000) {
      n = Math.max(1, Math.ceil(left / BOTTLE_STEP_MAX_ML));
      times = Array.from({ length: n }, (_, i) => nowMs + i * CATCHUP_GAP_MIN * 60000);
    } else {
      n = Math.max(
        2,
        Math.round(span / Math.max(gap, CATCHUP_GAP_MIN * 60000)) + 1,
        Math.ceil(left / BOTTLE_STEP_MAX_ML),
      );
      times = Array.from({ length: n }, (_, i) => nowMs + (i * span) / (n - 1));
    }
    let amounts = split(left, n);
    // never more than 500 ml in one step: when rounding still leaves a bigger one, use one more step
    while (amounts.some((ml) => ml > BOTTLE_STEP_MAX_ML)) {
      n++;
      amounts = split(left, n);
      times =
        span < CATCHUP_GAP_MIN * 60000
          ? Array.from({ length: n }, (_, i) => nowMs + i * CATCHUP_GAP_MIN * 60000)
          : Array.from({ length: n }, (_, i) => nowMs + (i * span) / (n - 1));
    }
    let level = drunk;
    amounts.forEach((ml, i) => {
      level += ml;
      out.steps.push({ at: Math.round(times[i] / 60000) * 60000, level, ml, mark: null });
    });
  }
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
  if (b.catchUp) return 'Catching up: ' + b.left + ' ml left, spread to ' + clock12(b.end);
  return s.ml + ' ml from your ' + b.size + ' ml bottle';
}

/** Everything a screen needs from settings and data: null when no bottle is open (or it is older than 8 h). */
export function bottleNowFor(
  data: AllData,
  settings: Settings,
  ensured: BottleOpen | null,
  nowMs: number,
): BottleNow | null {
  if (!ensured || !ensured.by) return null;
  return bottleNow(ensured, bottleDrunk(data, ensured, nowMs), nowMs, bedMsOf(settings, nowMs));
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

/** Reminders: one per step still to come (the next one too when it is not due yet). */
export function bottleStepAlerts(b: BottleNow, nowMs: number, horizon: number): ScheduleItem[] {
  return b.steps
    .filter((s) => s.at > nowMs + 60000 && s.at <= horizon)
    .map((s, i) => ({
      at: s.at,
      title: 'Your water bottle',
      body:
        (s.mark !== null ? 'Drink to mark ' + s.mark + ' now (' + s.ml + ' ml).' : 'Drink ' + s.ml + ' ml now.') +
        ' Finish by ' +
        clock12(b.end) +
        '.',
      tag: 'bp' + i,
    }));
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

/** The day key a bottle step entry goes into. */
export function stepDayKey(nowMs: number): DayKey {
  return getTodayKey(new Date(nowMs));
}
