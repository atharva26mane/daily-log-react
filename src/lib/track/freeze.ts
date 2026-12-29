// Gentle streaks (Part B #8): one free "freeze" per week per streak. A missed day that should have been done is
// covered by that week's freeze (Monday to Sunday), used by itself. A frozen day keeps the streak going but does
// not add to it. Two missed due days in a row always end it (so a weekly habit cannot live on freezes). Today never breaks a streak: it is still in progress.
import { mondayOf, shiftDateKey, type DayKey } from '../time/day';

export interface FreezeStreak {
  /** done days in the current run */
  n: number;
  /** missed days that a freeze covered, newest first */
  frozen: DayKey[];
}

/** How far back a streak is looked at (a year is plenty and keeps it quick). */
const MAX_BACK = 400;

/**
 * The current streak with freezes.
 * `due(k)`: should this day be done (a habit only on some weekdays); days that are not due are skipped.
 * `done(k)`: was it done. `first`: the first day the streak can exist (nothing before it counts or freezes).
 */
export function freezeStreak(
  due: (k: DayKey) => boolean,
  done: (k: DayKey) => boolean,
  today: DayKey,
  first: DayKey,
): FreezeStreak {
  let n = 0;
  const frozen: DayKey[] = [];
  const used = new Set<DayKey>();
  let k = today;
  let missed = false; // the due day after this one (newer) was missed too
  for (let i = 0; i < MAX_BACK && k >= first; i++, k = shiftDateKey(k, -1)) {
    if (!due(k)) continue;
    if (done(k)) {
      n++;
      missed = false;
      continue;
    }
    if (k === today) continue;
    const wk = mondayOf(k);
    if (missed || used.has(wk)) break;
    missed = true;
    // a freeze only bridges to an earlier done day; a freeze at the very start of a run is not kept
    used.add(wk);
    frozen.push(k);
  }
  // freezes older than the oldest done day of the run bridge nothing: drop them
  while (frozen.length && n > 0) {
    const last = frozen[frozen.length - 1];
    let anyDoneBefore = false;
    for (let j = 1, d = shiftDateKey(last, -1); j < 8 && d >= first; j++, d = shiftDateKey(d, -1)) {
      if (due(d)) {
        anyDoneBefore = done(d);
        break;
      }
    }
    if (anyDoneBefore) break;
    frozen.pop();
  }
  if (n === 0) return { n: 0, frozen: [] };
  return { n, frozen };
}

/** "1 freeze used this week" style line, or '' when none was used this week. */
export function freezeLine(s: FreezeStreak, today: DayKey): string {
  const wk = mondayOf(today);
  return s.frozen.some((k) => mondayOf(k) === wk) ? 'Freeze used this week' : '';
}
