// What the water screens write. Every change goes through src/lib and the store's one path (store.commit), like the
// old handlers (addQuickWater, the bottle block, the plan sheet). Screens call these, never the store.
import { schedSoon } from '../../app/native';
import { addQuickWater } from '../../app/quickWater';
import { ui } from '../../app/ui';
import { toast } from '../../components/toast';
import { showToast } from '../../components/kit';
import { store } from '../../lib/storage/store';
import type { Entry, Settings } from '../../lib/storage/types';
import { getTodayKey, type DayKey } from '../../lib/time/day';
import {
  BOTTLE_ALREADY_TOAST_TEXT,
  BOTTLE_UNDO_TOAST,
  bottleLog,
  bottleRestToLog,
  bottleSize,
  finishBottle,
  finishToast,
  startBottle,
  undoBottle,
  type BottleLast,
} from '../../lib/water/bottle';
import { bottleDrunk } from '../../lib/water/bottleSteps';
import { bottleNothing, bottleStepDone } from '../../lib/home/inputs';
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
  store.commit({ data: { ...store.data, [key]: [...list, ...entries] } });
}

/** Replace the settings and save. */
export function saveSettingsWith(next: Settings): void {
  store.commit({ settings: next });
}
export function patchSettings(patch: Partial<Settings>): void {
  saveSettingsWith({ ...store.settings, ...patch });
}

export { addQuickWater };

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
  const data = { ...store.data };
  r.days.forEach((d) => {
    data[d.key] = [...(Array.isArray(data[d.key]) ? data[d.key] : []), ...d.entries];
  });
  store.commit({
    data,
    settings: { ...store.settings, bottleOpen: null, bottleLast: r.last },
  });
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
  const rest = bottleRestToLog(f.total, had);
  if (!rest) {
    saveSettingsWith({ ...store.settings, bottleOpen: null });
    schedSoon();
    toast(BOTTLE_ALREADY_TOAST);
    return;
  }
  const n = bottleLogDrink(rest, f.from, endMs);
  toast(finishToast(rest, n));
}
export const BOTTLE_ALREADY_TOAST = BOTTLE_ALREADY_TOAST_TEXT;

/** "Drank it" on the open bottle's next step (Home's Next up and the Water tab): log it now. `ml` = a different amount. */
export function bottleStepDrank(ml?: number): boolean {
  const r = bottleStepDone(store.data, store.settings, store.waterTarget, new Date(), Math.random, ml);
  if (!r) {
    bottleNothingToast();
    return false;
  }
  const list = Array.isArray(store.data[r.key]) ? store.data[r.key] : [];
  store.commit({ data: { ...store.data, [r.key]: [...list, r.entry] }, settings: r.settings });
  buzz(12);
  schedSoon();
  toast(r.toast);
  return true;
}

/** "Drank it" had nothing to log: say why, and offer the next move. */
export function bottleNothingToast(): void {
  const why = bottleNothing(store.data, store.settings, store.waterTarget, new Date());
  if (why === 'bed') {
    showToast('No more sips this close to bedtime.', {
      action: 'Finish bottle',
      onAction: () => ui.open('bottle', { mode: 'finish' }),
    });
    return;
  }
  if (why === 'done') {
    showToast('All sips of this bottle are done.', {
      action: 'Finish bottle',
      onAction: () => ui.open('bottle', { mode: 'finish' }),
    });
    return;
  }
  const start = () => {
    if (!bottleSize(store.settings)) ui.open('bottle', { mode: 'size', after: true });
    else bottleStart();
  };
  showToast(
    why === 'old' ? 'That bottle is too old to log. Finish it or start a new one.' : 'No bottle is open right now.',
    {
      action: 'Start new bottle',
      onAction: () => {
        if (why === 'old') patchSettings({ bottleOpen: null });
        start();
      },
    },
  );
}

/** Old `undo`. */
export function bottleUndo(): void {
  const L = store.settings.bottleLast as BottleLast | null | undefined;
  if (!L) return;
  const r = undoBottle(store.data, L);
  store.commit({
    data: r ? { ...store.data, [r.key]: r.list, ...(r.more ? { [r.more.key]: r.more.list } : {}) } : undefined,
    settings: { ...store.settings, bottleLast: null },
  });
  toast(BOTTLE_UNDO_TOAST);
}

/** Close every open sheet except `keep` (old `.overlay.open` loop). */
export function closeOtherSheets(keep?: string): void {
  ui.openNames().forEach((n) => {
    if (n !== keep) ui.close(n);
  });
}
