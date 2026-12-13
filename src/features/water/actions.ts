// What the water screens write. Every change goes through src/lib and is saved with store.saveData /
// store.saveSettings, like the old handlers (addQuickWater, the bottle block, the plan sheet).
import { schedSoon } from '../../app/native';
import { ui } from '../../app/ui';
import { toast } from '../../components/toast';
import { store } from '../../lib/storage/store';
import type { Entry, Settings } from '../../lib/storage/types';
import { getTodayKey, type DayKey } from '../../lib/time/day';
import { quickWaterEntry, quickWaterToast } from '../../lib/water/quick';
import {
  BOTTLE_UNDO_TOAST,
  bottleLog,
  finishBottle,
  finishToast,
  startBottle,
  undoBottle,
  type BottleLast,
} from '../../lib/water/bottle';
import { bottleDrunk } from '../../lib/water/bottleSteps';
import { bottleStepDone } from '../../lib/home/inputs';
import { buzz, pour } from './fx';

/** The day the today page shows (old activeDateKey). */
export function activeKey(now: Date = new Date()): DayKey {
  const d = ui.day;
  return d && d !== getTodayKey(now) ? d : getTodayKey(now);
}
/** Old viewingPastDay. */
export function isPast(now: Date = new Date()): boolean {
  const d = ui.day;
  return !!d && d !== getTodayKey(now);
}

/** Add entries to a day and save (old `allData[key].push(...); saveData()`). */
export function addEntries(key: DayKey, entries: Entry[]): void {
  const list = Array.isArray(store.data[key]) ? store.data[key] : [];
  store.data = { ...store.data, [key]: [...list, ...entries] };
  store.saveData();
}

/** Replace the settings and save. */
export function saveSettingsWith(next: Settings): void {
  store.settings = next;
  store.saveSettings();
}
export function patchSettings(patch: Partial<Settings>): void {
  saveSettingsWith({ ...store.settings, ...patch });
}

/** Old `addQuickWater(ml)`: "water N ml" now, on the day shown; toast "Added N ml". */
export function addQuickWater(ml: number): void {
  const now = new Date();
  addEntries(activeKey(now), [quickWaterEntry(ml, now)]);
  toast(quickWaterToast(ml));
}

/** Old logWater of the plan cards: splash from the button, then add. */
export function logWater(ml: number, from?: Element | null): void {
  ml = Math.round(+ml || 0);
  if (!(ml > 0)) return;
  if (from) pour(from);
  addQuickWater(ml);
}

// ---------- bottle (old window.__bottle) ----------

/** Old `start(atMs)`. */
export function bottleStart(atMs?: number): void {
  const r = startBottle(store.settings, Date.now(), atMs);
  saveSettingsWith({ ...store.settings, bottleOpen: r.open, bottleLast: null });
  schedSoon();
  toast(r.toast);
}

/** Old `logDrink`: the bottle's parts as water entries (bottle: true). Returns the number of parts. */
export function bottleLogDrink(total: number, startMs: number, endMs?: number | null): number {
  const r = bottleLog(total, startMs, endMs, new Date());
  const list = Array.isArray(store.data[r.key]) ? store.data[r.key] : [];
  store.data = { ...store.data, [r.key]: [...list, ...r.entries] };
  store.settings = { ...store.settings, bottleOpen: null, bottleLast: r.last };
  store.saveData();
  store.saveSettings();
  const tank = document.getElementById('tank');
  if (tank) pour(tank);
  buzz(15);
  schedSoon();
  return r.n;
}

/** Old `finish(ml, startMs, endMs)`. */
export function bottleFinish(ml?: number | null, startMs?: number | null, endMs?: number | null): void {
  const nowMs = Date.now();
  const f = finishBottle(store.settings, nowMs, ml, startMs);
  if (!f) return;
  // water already logged since the bottle was started (its steps, or any other water) counts toward it
  const open = store.settings.bottleOpen;
  const had = open && open.start ? bottleDrunk(store.data, open, nowMs) : 0;
  const rest = f.total - had;
  if (rest < 5) {
    saveSettingsWith({ ...store.settings, bottleOpen: null });
    schedSoon();
    toast(BOTTLE_ALREADY_TOAST);
    return;
  }
  const n = bottleLogDrink(rest, f.from, endMs);
  toast(finishToast(rest, n));
}
export const BOTTLE_ALREADY_TOAST = 'Bottle finished. Its water is already logged';

/** "Drank it" on the open bottle's next step (Home's Next up and the Water tab): log it now. */
export function bottleStepDrank(): boolean {
  const r = bottleStepDone(store.data, store.settings, store.waterTarget, new Date());
  if (!r) return false;
  const list = Array.isArray(store.data[r.key]) ? store.data[r.key] : [];
  store.data = { ...store.data, [r.key]: [...list, r.entry] };
  store.settings = r.settings;
  store.saveData();
  store.saveSettings();
  buzz(12);
  schedSoon();
  toast(r.toast);
  return true;
}

/** Old `undo`. */
export function bottleUndo(): void {
  const L = store.settings.bottleLast as BottleLast | null | undefined;
  if (!L) return;
  const r = undoBottle(store.data, L);
  if (r) store.data = { ...store.data, [r.key]: r.list };
  store.settings = { ...store.settings, bottleLast: null };
  store.saveData();
  store.saveSettings();
  toast(BOTTLE_UNDO_TOAST);
}

/** Close every open sheet except `keep` (old `.overlay.open` loop). */
export function closeOtherSheets(keep?: string): void {
  ui.openNames().forEach((n) => {
    if (n !== keep) ui.close(n);
  });
}
