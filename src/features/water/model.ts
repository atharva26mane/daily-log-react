// What the water screens read, worked out once per redraw from the store and the clock (all via src/lib).
import { store } from '../../lib/storage/store';
import { getTodayKey, type DayKey } from '../../lib/time/day';
import { dayEntries, extractWaterMl, getWaterTotal } from '../../lib/water/amount';
import type { CrabPlan } from '../../lib/forest/crab';
import { wpIsOn } from '../../lib/waterPlan/v1/diary';
import { today as wpToday, type WpToday } from '../../lib/waterPlan/v1/today';
import { planToday } from '../../lib/waterPlan/v2/ui';
import type { Wp2PlanOn } from '../../lib/waterPlan/v2/engine';
import { activeKey, isPast } from './actions';

export interface WaterNow {
  now: Date;
  todayKey: DayKey;
  key: DayKey;
  past: boolean;
  target: number;
  /** total of the day shown */
  total: number;
  /** total of today */
  todayTotal: number;
}

export function waterNow(now: Date = new Date()): WaterNow {
  const todayKey = getTodayKey(now);
  const key = activeKey(now);
  return {
    now,
    todayKey,
    key,
    past: isPast(now),
    target: store.waterTarget,
    total: getWaterTotal(dayEntries(store.data, key), store.settings),
    todayTotal: getWaterTotal(dayEntries(store.data, todayKey), store.settings),
  };
}

/** Water plan v1 today, or null when it is off (old `__wp.on() ? __wp.today() : null`). */
export function v1Today(now: Date): WpToday | null {
  if (!wpIsOn(store.settings)) return null;
  try {
    return wpToday({ data: store.data, settings: store.settings, now });
  } catch {
    return null;
  }
}

/** Water plan v2 today (old `__wp2ui.plan()`), or null. */
export function v2Plan(now: Date): Wp2PlanOn | null {
  try {
    return planToday({ data: store.data, settings: store.settings, now });
  } catch {
    return null;
  }
}

/** The v1 plan as the crab sees it. */
export function crabPlanOf(T: WpToday | null): CrabPlan | null {
  if (!T) return null;
  const s = (x: WpToday['L']['due']) => (x ? { amt: x.amt as number, at: x.at } : null);
  return { on: true, status: T.L.status, due: s(T.L.due), next: s(T.L.next) };
}

/** Mapping used by the ghost race: ml of a water entry. */
export const mlOf = (e: { text: string }): number => extractWaterMl(e.text, store.settings);

/** Water plan v1 today whether or not it is on (the plan sheet's `today()`). */
export function v1TodayAny(now: Date): WpToday | null {
  try {
    return wpToday({ data: store.data, settings: store.settings, now });
  } catch {
    return null;
  }
}
