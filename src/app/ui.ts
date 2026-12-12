// Small shared UI state: which tab is shown and which sheets (old ".overlay" modals) are open.
// Features open each other's sheets through this, the same way the old page called
// document.getElementById('x-modal').classList.add('open') or window.__go(target).
import { useSyncExternalStore } from 'react';
import type { TabName } from '../components/TabBar';

type Listener = () => void;
const listeners = new Set<Listener>();
let version = 0;
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

let tab: TabName = 'home';
/** Day the today page / history shows (null = today). */
let day: string | null = null;
const open = new Map<string, unknown>();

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
  setTab(t: TabName) {
    if (t === tab) return;
    tab = t;
    emit();
  },
  setDay(d: string | null) {
    day = d;
    emit();
  },
  /** Open a sheet by name (e.g. 'entry', 'settings', 'todos'), with an optional argument. */
  open(name: string, arg: unknown = true) {
    open.set(name, arg);
    emit();
  },
  close(name: string) {
    if (!open.has(name)) return;
    open.delete(name);
    emit();
  },
  isOpen: (name: string) => open.has(name),
  arg: <T = unknown>(name: string) => open.get(name) as T | undefined,
  /** Names of open sheets, oldest first. */
  openNames: () => [...open.keys()],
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
