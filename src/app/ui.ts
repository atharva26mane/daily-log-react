// Small shared UI state: which tab is shown and which sheets (old ".overlay" modals) are open.
// Features open each other's sheets through this, the same way the old page called
// document.getElementById('x-modal').classList.add('open') or window.__go(target).
import { useSyncExternalStore } from 'react';
import type { TabName } from '../components/TabBar';
import { litTab } from '../lib/home/tabs';
import { getTodayKey } from '../lib/time/day';

type Listener = () => void;
const listeners = new Set<Listener>();
let version = 0;
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

let tab: TabName = 'home';
/**
 * The page under Settings. Settings opens from the More tab (ask "Simpler screens", part 4), so leaving it shows
 * More again, wherever it was opened from (a Home button, a link, the AI): More is the one way back.
 */
const underSettings: TabName = 'more';
/** Day the today page / history shows (null = today). */
let day: string | null = null;
const open = new Map<string, unknown>();
/**
 * Sheets asked to open while their code is still loading (the first moments after start, see Screens.tsx).
 * They open once it has loaded, so each sheet is first in the page closed and then opens with its usual
 * fade, the same as when all the code came in one file. null = not waiting (the normal case).
 */
let held: Array<[string, unknown]> | null = null;
let waiting: Array<() => void> = [];

export const ui = {
  subscribe(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  getVersion: () => version,
  get tab() {
    return tab;
  },
  get day() {
    return day;
  },
  /** The page under the Settings page (what shows again when it closes). */
  get underSettings() {
    return underSettings;
  },
  /**
   * Close the Settings page and show the page under it again (old `closeSet`, or a row handler's
   * `$('settings-modal').classList.remove('open')`). Nothing happens when Settings is not showing.
   */
  leaveSettings() {
    if (tab === 'settings') ui.setTab(underSettings);
  },
  setTab(t: TabName) {
    if (t === tab) return;
    tab = t;
    // away from Home / Water / History a past day is left: + must not write to it from another page
    if (t !== 'home' && t !== 'water' && t !== 'history') day = null;
    emit();
  },
  /**
   * A tap on the bottom tab bar (old home-tabs click handler and `go`, old index.html ~2348-2377).
   * Any tab first closes the Settings page. Home and Water go back to today (old `toToday`) and to the top.
   * More while Settings shows goes back to the More page.
   */
  pickTab(t: TabName) {
    if (t !== 'settings') ui.leaveSettings();
    if (t === 'add') return ui.open('add');
    if (t === 'settings') {
      ui.setTab('settings');
    } else {
      if ((t === 'home' || t === 'water') && day !== null) ui.setDay(null);
      ui.setTab(t);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  },
  /** The lit tab (old `sync`): on a past day Home is lit, whatever the view. */
  litTab(now: Date = new Date()): TabName {
    const past = !!day && day !== getTodayKey(now);
    return (
      litTab({
        settingsOpen: tab === 'settings',
        onMore: tab === 'more',
        onHistory: tab === 'history',
        onMain: tab === 'home' || tab === 'water',
        pastDay: past,
        mode: tab === 'water' ? 'water' : 'home',
      }) ?? tab
    );
  },
  setDay(d: string | null) {
    day = d;
    emit();
  },
  /** Open a sheet by name (e.g. 'entry', 'settings', 'todos'), with an optional argument. */
  open(name: string, arg: unknown = true) {
    if (held) {
      held.push([name, arg]);
      emit();
      return;
    }
    open.set(name, arg);
    emit();
  },
  close(name: string) {
    if (held) held = held.filter(([n]) => n !== name);
    if (!open.has(name)) return;
    open.delete(name);
    emit();
  },
  isOpen: (name: string) => open.has(name),
  arg: <T = unknown>(name: string) => open.get(name) as T | undefined,
  /** What a sheet that still waits for its code was asked to open with (undefined: not waiting). */
  waitingArg: (name: string): unknown => held?.filter(([n]) => n === name).at(-1)?.[1],
  /** Names of open sheets, oldest first. */
  openNames: () => [...open.keys()],
  /** The sheets' code is loading: opens wait until `releaseOpens` (Screens.tsx). */
  holdOpens() {
    if (!held) held = [];
  },
  /** The sheets are in the page (closed): open the ones that were asked for meanwhile, in order. */
  releaseOpens() {
    const q = held;
    held = null;
    if (q && q.length) {
      // let the browser see the closed sheets first, so the open fade runs (old sheets were always in the page)
      void document.body.offsetWidth;
      q.forEach(([n, a]) => ui.open(n, a));
    }
    const w = waiting;
    waiting = [];
    w.forEach((f) => f());
  },
  /** Resolves once the sheets are in the page (right away when nothing is held). */
  sheetsIn(): Promise<void> {
    return held ? new Promise<void>((r) => waiting.push(r)) : Promise.resolve();
  },
};

/** Re-render on any UI change. */
export function useUi() {
  useSyncExternalStore(ui.subscribe, ui.getVersion);
  return ui;
}

/** { open, arg } of one sheet. */
export function useSheet<T = unknown>(name: string) {
  useUi();
  return { open: ui.isOpen(name), arg: ui.arg<T>(name), close: () => ui.close(name) };
}
