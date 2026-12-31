// The app's actions: the only way screens change data, settings and this phone's own choices (docs/LIVE-UPDATES.md).
// Each one goes through the store's one path (src/lib/storage/store.ts `commit` / `setLocal`): saved, the cloud told,
// and one change sent to every screen, the widgets and the alarms. Screens never write to storage themselves
// (tests/unit/live-guard.test.ts). Feature actions (water, to-dos, entries, ...) live in each feature's actions file
// and are built on these.
import { store } from '../lib/storage/store';
import { KEYS } from '../lib/storage/keys';
import { lsGet } from '../lib/storage/local';
import type { AllData, Entry, Settings } from '../lib/storage/types';

/** Replace the settings. */
export function setSettings(next: Settings): void {
  store.commit({ settings: next });
}
/** Change some settings. */
export function patchSettings(patch: Partial<Settings>): void {
  store.patchSettings(patch);
}
/** Change the settings with a function of the current ones. */
export function updateSettings(fn: (s: Settings) => Settings): void {
  store.commit({ settings: fn(store.settings) });
}
/** Replace the data. */
export function setData(next: AllData): void {
  store.commit({ data: next });
}
/** Change the data with a function of the current data. */
export function updateData(fn: (d: AllData) => AllData): void {
  store.updateData(fn);
}
/** Data and settings together: one save, one change. */
export function setDataAndSettings(data: AllData, settings: Settings): void {
  store.commit({ data, settings });
}
/** Add entries to a day. */
export function addEntries(key: string, entries: Entry[]): void {
  updateData((d) => ({ ...d, [key]: [...(Array.isArray(d[key]) ? d[key] : []), ...entries] }));
}
/** One of this phone's own choices (theme, sounds, text size, alerts here, a card hidden today, ...). */
export function setPref(key: string, value: string | null): void {
  store.setLocal(key, value);
}
/** setPref with a JSON value. */
export function setPrefJson(key: string, value: unknown): void {
  store.setLocalJson(key, value);
}
/** Redraw every screen after a change that lives outside storage (the theme class on the page, the weather sky). */
export function redraw(what: string): void {
  store.touch([what]);
}
/** A note this phone keeps for itself that no screen shows (a cache, a count): saved without a redraw. */
export function setNote(key: string, value: string | null): void {
  store.setLocal(key, value, { quiet: true });
}
/** The kit's light / dark / phone choice (daily_log_ds_v1 mode). Other keys already stored there are kept. */
export function setKitMode(mode: 'light' | 'dark' | 'device'): void {
  let prev: Record<string, unknown> = {};
  try {
    const p = JSON.parse(lsGet(KEYS.dsPrefs) || '{}');
    if (p && typeof p === 'object') prev = p as Record<string, unknown>;
  } catch {
    prev = {};
  }
  setPrefJson(KEYS.dsPrefs, { ...prev, mode });
}
