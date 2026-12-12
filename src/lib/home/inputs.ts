// Gathers what Home reads from the other areas, the way the old page read window.__wp2ui.plan(),
// window.__bottlePace.homeItems(), window.__wp (v1 plan) and window.__todoStat(). Pure: data + settings + now in.
import type { AllData, Settings } from '../storage/types';
import { getTodayKey } from '../time/day';
import { dayEntries, getWaterTotal } from '../water/amount';
import { ensureBy, paceHomeItems, paceOpen, paceState, paceTick, planRate } from '../water/bottlePace';
import { wpIsOn } from '../waterPlan/v1/diary';
import { today as wpToday } from '../waterPlan/v1/today';
import { planToday } from '../waterPlan/v2/ui';
import type { CrabPlan } from '../forest/crab';
import type { HomeBottleItem, HomeItemsInput, HomeWp2Plan } from './next';

/** `__wp2ui.plan()`; null when the dynamic plan is off (or fails). */
export function wp2Plan(data: AllData, settings: Settings, now: Date) {
  try {
    return planToday({ data, settings, now });
  } catch {
    return null;
  }
}

function ensuredBottle(data: AllData, settings: Settings, target: number, now: Date) {
  const nowMs = now.getTime();
  const o = paceOpen(settings.bottleOpen, nowMs);
  if (!o) return null;
  const P = wp2Plan(data, settings, now);
  const rate = planRate({
    wp2: P ? { goal: P.goal, drunk: P.drunk, stop: P.stop, now: P.now } : null,
    target,
    todayEntries: dayEntries(data, getTodayKey(now)),
    now,
  });
  return ensureBy(o, rate).o;
}

/** `__bottlePace.homeItems()`: the open bottle's steps still to come, or null. */
export function bottleHomeItems(data: AllData, settings: Settings, target: number, now: Date): HomeBottleItem[] | null {
  try {
    const o = ensuredBottle(data, settings, target, now);
    return o ? paceHomeItems(paceState(o, now.getTime()), now.getTime()) : null;
  } catch {
    return null;
  }
}

/** `__bottlePace.tick()` as the Home "Done" pill calls it: the new settings and the toast, or null when nothing to do. */
export function bottleStepDone(
  data: AllData,
  settings: Settings,
  target: number,
  now: Date,
): { settings: Settings; toast: string | null } | null {
  try {
    const o = ensuredBottle(data, settings, target, now);
    if (!o) return null;
    const r = paceTick(o, now.getTime());
    if (!r) return null;
    return { settings: { ...settings, bottleOpen: r.o }, toast: r.toast };
  } catch {
    return null;
  }
}

/** Everything `homeItems` needs. */
export function homeItemsInput(data: AllData, settings: Settings, target: number, now: Date): HomeItemsInput {
  return {
    now,
    todayKey: getTodayKey(now),
    todos: settings.todos,
    reminders: settings.reminders && settings.reminders.custom,
    plan: wp2Plan(data, settings, now) as HomeWp2Plan | null,
    bottle: bottleHomeItems(data, settings, target, now),
  };
}

/** The v1 water plan as the crab and the morning card read it (`__wp.on()`, `__wp.today().L`). */
export function crabPlan(data: AllData, settings: Settings, now: Date): CrabPlan | null {
  if (!wpIsOn(settings)) return { on: false };
  try {
    const L = wpToday({ data, settings, now }).L;
    const sl = (s: { amt?: number; at: number } | null) => (s ? { amt: s.amt || 0, at: s.at } : null);
    return { on: true, status: L.status, due: sl(L.due), next: sl(L.next) };
  } catch {
    return { on: false };
  }
}

/** Morning card's "First glass now" amount from the v1 plan, null when the plan is off. */
export function planFirstMl(plan: CrabPlan | null): number | null {
  if (!plan || !plan.on) return null;
  const s = plan.due || plan.next;
  return s ? s.amt : null;
}

/** Today's water total. */
export function todayWater(data: AllData, now: Date): number {
  return getWaterTotal(dayEntries(data, getTodayKey(now)));
}
