// The water tank (hero) numbers, "since last water" timer, the 7 shells, the crab toast,
// the once-a-day goal celebration check and the pour-to-log amount.
// Ports from old index.html: renderMain tank part (~4950-4966), window.__fx.tank goal check (~3150-3165),
// renderShells (~5139), hms / lastWaterDate / updateSince (~5294-5318), crab click (~5354),
// pour pointermove / pourEnd (~9988-10027).
import type { AllData, Entry } from '../storage/types';
import { DAYS, keyToDate, NEW_DAY_HOUR, pad2, shiftDateKey, sortEntries, type DayKey } from '../time/day';
import { dayEntries, getWaterTotal, waterEntries } from './amount';

export interface TankView {
  total: number;
  /** 0-100 */
  pct: number;
  done: boolean;
  /** "N ml to go of 2500" or "Target reached (2500 ml)" */
  sub: string;
  /** CSS --drop value in % (an empty tank shows lower: 120). */
  drop: number;
}

export function tankView(total: number, target: number): TankView {
  const pct = Math.min(100, (total / target) * 100);
  const done = total >= target;
  return {
    total,
    pct,
    done,
    sub: done ? 'Target reached (' + target + ' ml)' : target - total + ' ml to go of ' + target,
    drop: pct === 0 ? 120 : 100 - pct,
  };
}

/**
 * The celebration runs when the total crosses the goal today (lastDone was false), on today only,
 * and only once a day: `seenKey` is the value of daily_log_goal_fx_v1. Returns true when it should run
 * (the caller then saves `key` under daily_log_goal_fx_v1).
 */
export function shouldCelebrate(
  lastDone: boolean | null,
  done: boolean,
  past: boolean,
  seenKey: string,
  key: DayKey,
): boolean {
  return !past && done && lastDone === false && seenKey !== key;
}

/** "01:23:45" */
export function hms(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return pad2(Math.floor(s / 3600)) + ':' + pad2(Math.floor((s % 3600) / 60)) + ':' + pad2(s % 60);
}

/** When the last water of the day was drunk. Water before 4 AM counts as the next calendar day. */
export function lastWaterDate(entries: readonly Entry[], key: DayKey): Date | null {
  const list = sortEntries(waterEntries(entries));
  if (list.length === 0) return null;
  const last = list[list.length - 1];
  const parts = (last.time || '00:00').split(':').map(Number);
  const base = keyToDate(key);
  if (parts[0] < NEW_DAY_HOUR) base.setDate(base.getDate() + 1);
  base.setHours(parts[0], parts[1] || 0, 0, 0);
  return base;
}

/** The "since last water" line, or null when it is hidden (past day). */
export function sinceText(entries: readonly Entry[], todayKey: DayKey, now: Date, past: boolean): string | null {
  if (past) return null;
  const lw = lastWaterDate(entries, todayKey);
  if (!lw) return 'No water logged yet today';
  const diff = (now.getTime() - lw.getTime()) / 1000;
  return diff < 0 ? 'Since last water --:--:--' : 'Since last water ' + hms(diff);
}

export interface Shell {
  key: DayKey;
  /** "Mon" */
  day: string;
  water: number;
  met: boolean;
  empty: boolean;
  sel: boolean;
  /** "-" when nothing was logged, else the ml */
  ml: string;
  /** aria label: "Mon, 2600 ml water, target reached" */
  label: string;
}

/** The 7 shells on the shore: the last 7 days, oldest first. */
export function shells(data: AllData, todayKey: DayKey, activeKey: DayKey, target: number): Shell[] {
  const out: Shell[] = [];
  for (let i = 6; i >= 0; i--) {
    const key = shiftDateKey(todayKey, -i);
    const entries = dayEntries(data, key);
    const water = getWaterTotal(entries);
    const met = water >= target;
    const day = DAYS[keyToDate(key).getDay()];
    const note = entries.length === 0 ? 'nothing logged' : water + ' ml water' + (met ? ', target reached' : '');
    out.push({
      key,
      day,
      water,
      met,
      empty: entries.length === 0,
      sel: key === activeKey,
      ml: entries.length === 0 ? '-' : String(water),
      label: day + ', ' + note,
    });
  }
  return out;
}

/** Tide height on the shore = today's % rounded. */
export function tide(total: number, target: number): number {
  return Math.round(Math.min(100, (total / target) * 100));
}

/** Toast when the crab is tapped. */
export function crabToast(total: number, target: number): string {
  return total >= target ? 'Target reached. Nice work!' : 'Water so far: ' + total + ' ml';
}

/** Pour to log: drag distance (px, up is positive) over 80% of the tank height = 1000 ml, steps of 10, max 1000. */
export function pourMl(dy: number, tankHeight: number): number {
  return Math.max(0, Math.min(1000, Math.round(((dy / (tankHeight * 0.8)) * 1000) / 10) * 10));
}

/** The tip text while pouring. */
export function pourTip(ml: number): string {
  return ml >= 10 ? '+' + ml + ' ml' : 'Drag up to pour';
}

/** Buzz once every 50 ml while pouring. */
export function pourBuzz(prevMl: number, ml: number): boolean {
  return Math.floor(ml / 50) !== Math.floor(prevMl / 50);
}

/** The tank fill preview (--drop %) while pouring. */
export function pourDrop(base: number, ml: number, target: number): number {
  const pct = Math.min(100, ((base + ml) / target) * 100);
  return pct === 0 ? 120 : 100 - pct;
}

/** Release logs only 10 ml or more. */
export function pourCommits(ml: number): boolean {
  return ml >= 10;
}
