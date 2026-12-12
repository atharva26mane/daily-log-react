// Ghost race: race against your best day of the last 30. Ports `bestDay` and `ghost` of the GHOST RACE block
// (old index.html ~9769-9806). Water ml of an entry comes from the water area, so `mlOf(entry)` is passed in.
import type { AllData, Entry } from '../storage/types';
import { keyToDate, shiftDateKey } from '../time/day';
import { dayMin, fmtNum, hm } from '../home/format';
import { MN, niceDay } from './forest';

export interface GhostPoint {
  m: number;
  ml: number;
}

export interface BestDay {
  k: string;
  list: GhostPoint[];
  tot: number;
  reach: number | null;
  score: number;
}

function dayWaters(data: AllData, key: string, mlOf: (e: Entry) => number): Entry[] {
  const v = data[key];
  return (Array.isArray(v) ? v : []).filter((e) => e.cat === 'water' && mlOf(e) > 0);
}

/** Cache key: changes when any of the last 30 days' water changes (old `gCache.sig`). */
export function bestDaySig(data: AllData, todayKey: string, goal: number, mlOf: (e: Entry) => number): string {
  let sig = todayKey + '|' + goal;
  for (let d = 1; d <= 30; d++) {
    const ws = dayWaters(data, shiftDateKey(todayKey, -d), mlOf);
    sig += '|' + ws.length + ':' + ws.map((e) => e.time + '=' + mlOf(e)).join(',');
  }
  return sig;
}

/**
 * Best of the last 30 days (not today): reaching the goal earliest wins, else the biggest day; days under 40% of
 * the goal never count.
 */
export function bestDay(data: AllData, todayKey: string, goal: number, mlOf: (e: Entry) => number): BestDay | null {
  let best: BestDay | null = null;
  for (let d = 1; d <= 30; d++) {
    const k = shiftDateKey(todayKey, -d);
    const ws = dayWaters(data, k, mlOf);
    if (!ws.length) continue;
    const list = ws
      .map((e) => ({ m: dayMin(e.time), ml: mlOf(e) }))
      .filter((x): x is GhostPoint => x.m !== null)
      .sort((a, b) => a.m - b.m);
    let tot = 0;
    let reach: number | null = null;
    list.forEach((x) => {
      tot += x.ml;
      if (reach === null && tot >= goal) reach = x.m;
    });
    const score = reach !== null ? 100000 - reach : tot;
    if (tot >= goal * 0.4 && (!best || score > best.score)) best = { k, list, tot, reach, score };
  }
  return best;
}

export interface GhostView {
  text: string;
  /** Tooltip "Best you (Mon 3 Jan)". */
  who: string;
  /**
   * OLD-BUG: the old code worked out a progress line (`pct`) but hid the line in every branch, so it never shows.
   * Kept as always false.
   */
  showLine: false;
}

/** The ghost text under the tank. null = hidden (no best day, or a past day is open). */
export function ghostView(
  b: BestDay | null,
  nowMin: number,
  mine: number,
  goal: number,
  viewingPastDay: boolean,
): GhostView | null {
  if (viewingPastDay || !b) return null;
  let g = 0;
  const first = b.list[0] ? b.list[0].m : null;
  b.list.forEach((x) => {
    if (x.m <= nowMin) g += x.ml;
  });
  const diff = mine - g;
  const d = keyToDate(b.k);
  const who = 'Best you (' + niceDay(b.k).split(' ').slice(0, 1)[0] + ' ' + d.getDate() + ' ' + MN[d.getMonth()] + ')';
  let t: string;
  // `first` is never null here: a best day always has at least one timed sip. hm(null) in the old code gave "00:00".
  if (g <= 0) t = 'Best you started at ' + hm(first === null ? 0 : first);
  else if (mine >= goal)
    t = 'Goal done. Best you ' + (b.reach !== null ? 'got there at ' + hm(b.reach) : 'had ' + fmtNum(b.tot) + ' ml');
  else if (diff >= 50) t = 'Ahead of best you by ' + fmtNum(diff) + ' ml';
  else if (diff <= -50) t = 'Best you had ' + fmtNum(g) + ' ml by now';
  else t = 'Neck and neck with best you';
  return { text: t, who, showLine: false };
}
