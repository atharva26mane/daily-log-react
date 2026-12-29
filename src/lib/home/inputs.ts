// Gathers what Home reads from the other areas, the way the old page read window.__wp2ui.plan(),
// window.__bottlePace.homeItems(), window.__wp (v1 plan) and window.__todoStat(). Pure: data + settings + now in.
import type { AllData, CustomReminder, Entry, Settings } from '../storage/types';
import { mealFire, mealOf, mealReason, mealShowTime } from '../reminders/meal';
import { getTodayKey, shiftDateKey } from '../time/day';
import { dayEntries, getWaterTotal } from '../water/amount';
import type { BottleOpen } from '../water/bottle';
import { clock12, ensureBy, paceOpen, planRate } from '../water/bottlePace';
import { extractWaterMl } from '../water/amount';
import { urineNow } from '../water/urine';
import {
  bottleDrives,
  bottleNowFor,
  bottleStepEntry,
  bottleStepSub,
  bottleStepText,
  type BottleNow,
} from '../water/bottleSteps';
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

/** The finish-by rate of the water plan now (ml per minute), for a bottle with no finish-by time yet. */
export function bottleRate(data: AllData, settings: Settings, target: number, now: Date): number {
  const P = wp2Plan(data, settings, now);
  return planRate({
    wp2: P ? { goal: P.goal, drunk: P.drunk, stop: P.stop, now: P.now } : null,
    target,
    todayEntries: dayEntries(data, getTodayKey(now)),
    now,
  });
}

export interface BottleLive {
  /** The open bottle with its finish-by time. */
  o: BottleOpen;
  /** The finish-by time was just set: save `o` in settings.bottleOpen. */
  changed: boolean;
  b: BottleNow | null;
  /** Why the catch-up steps are 15 or 20 min apart (from the urine data), '' for the default. */
  why: string;
}

/** The open bottle (started less than 8 h ago) and where it stands, or null. */
export function bottleLive(data: AllData, settings: Settings, target: number, now: Date): BottleLive | null {
  try {
    const nowMs = now.getTime();
    const o = paceOpen(settings.bottleOpen, nowMs);
    if (!o) return null;
    const e = ensureBy(o, o.by && o.by > o.start ? 0 : bottleRate(data, settings, target, now));
    return {
      o: e.o,
      changed: e.changed,
      b: bottleNowFor(data, settings, e.o, nowMs),
      why: urineNow(data, nowMs).gapWhy,
    };
  } catch {
    return null;
  }
}

/** Day minutes (00:00-03:59 count as 1440+), Home's scale. */
function homeMin(ms: number): number {
  const d = new Date(ms);
  const m = d.getHours() * 60 + d.getMinutes();
  return m < 240 ? m + 1440 : m;
}

/** The open bottle's steps still to come, for Next up and Later today; null when no bottle drives Home. */
export function bottleHomeItems(data: AllData, settings: Settings, target: number, now: Date): HomeBottleItem[] | null {
  const L = bottleLive(data, settings, target, now);
  const b = L && L.b;
  if (!bottleDrives(b)) return null;
  const nowMs = now.getTime();
  return b.steps.map((s, k) => {
    const due = k === 0 && b.due;
    return {
      kind: 'bottle' as const,
      at: due ? homeMin(nowMs) : homeMin(s.at),
      ml: s.ml,
      due,
      by: clock12(b.end),
      size: b.size,
      what: bottleStepText(s, nowMs),
      sub: bottleStepSub(b, s),
    };
  });
}

export interface BottleStepResult {
  /** Day the water goes into. */
  key: string;
  entry: Entry;
  /** New settings (finish-by saved; the bottle closed when this step finished it). */
  settings: Settings;
  finished: boolean;
  toast: string;
}

/** "Drank it" on the bottle's next step: the water entry to log now, and the bottle closed when it is empty. */
export function bottleStepDone(
  data: AllData,
  settings: Settings,
  target: number,
  now: Date,
  rand: () => number = Math.random,
  mlOverride?: number,
): BottleStepResult | null {
  const L = bottleLive(data, settings, target, now);
  const b = L && L.b;
  if (!L || !bottleDrives(b) || !b.next) return null;
  const nowMs = now.getTime();
  const ml = mlOverride && mlOverride > 0 ? Math.round(mlOverride) : b.next.ml;
  const entry = bottleStepEntry(ml, nowMs, rand);
  const key = getTodayKey(now);
  const finished = b.drunk + ml >= b.size;
  if (!finished)
    return {
      key,
      entry,
      settings: L.changed ? { ...settings, bottleOpen: L.o } : settings,
      finished,
      toast: 'Logged ' + ml + ' ml from your bottle',
    };
  // the last step: the bottle is done; its step water can be undone together from the bottle strip
  const ids: string[] = [];
  let undoMl = ml; // what Undo really takes back: the steps, not other water counted in the bottle
  [shiftDateKey(key, -1), key].forEach((k) => {
    (Array.isArray(data[k]) ? data[k] : []).forEach((e) => {
      if (!e.bottle || (Number(e.createdAt) || 0) < L.o.start) return;
      ids.push(e.id);
      undoMl += extractWaterMl(e.text) || 0;
    });
  });
  ids.push(entry.id);
  return {
    key,
    entry,
    settings: { ...settings, bottleOpen: null, bottleLast: { key, ids, ml: undoMl, n: ids.length, at: nowMs } },
    finished,
    toast: 'Bottle finished: ' + (b.drunk + ml) + ' ml logged',
  };
}

/**
 * Reminders for Next up: a meal-linked one shows at today's time (it moves with the meal) with its reason line,
 * and a "before" one skipped today because the meal was early is left out.
 */
export function homeReminders(
  data: AllData,
  settings: Settings,
  now: Date,
): (CustomReminder & { why?: string })[] | undefined {
  const list = settings.reminders && settings.reminders.custom;
  if (!list) return list;
  return list.map((r) => {
    const ml = mealOf(r);
    if (!ml) return r;
    const f = mealFire(ml, data, settings, now, 0);
    if (f.at == null) return { ...r, on: false };
    return { ...r, time: mealShowTime(f), why: cap(mealReason(ml, f)) };
  });
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Everything `homeItems` needs. */
export function homeItemsInput(data: AllData, settings: Settings, target: number, now: Date): HomeItemsInput {
  return {
    now,
    todayKey: getTodayKey(now),
    todos: settings.todos,
    reminders: homeReminders(data, settings, now),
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

/** Why "Drank it" has nothing to log: no bottle open, too old, too close to bed, or every sip is done. */
export function bottleNothing(data: AllData, settings: Settings, target: number, now: Date): 'none' | 'old' | 'bed' | 'done' {
  const o = settings.bottleOpen;
  if (!o || !o.start) return 'none';
  if (!paceOpen(o, now.getTime())) return 'old';
  const L = bottleLive(data, settings, target, now);
  if (!L) return 'old';
  return L.b && L.b.short && !L.b.next ? 'bed' : 'done';
}
