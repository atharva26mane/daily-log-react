// Work that goes on while the person keeps using the app: an update download, a backup. One small store, so any screen
// can show how far it is (components/ActivityPill.tsx shows it above the tab bar).
import { useSyncExternalStore } from 'react';

export interface Activity {
  id: string;
  label: string;
  /** 0 to 100, or null while it is not known how long it takes. */
  percent: number | null;
  /** The person put the pill away. The work goes on. */
  hidden: boolean;
  /** Which start it belongs to. */
  run: number;
}

export interface ActivityHandle {
  /** The percent never goes back, whatever order the phone reports in. */
  update(o: { label?: string; percent?: number | null }): void;
  end(): void;
}

let runs = 0;
let list: readonly Activity[] = [];
const subs = new Set<() => void>();
const set = (next: readonly Activity[]) => {
  list = next;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const activities = (): readonly Activity[] => list;
export const useActivities = (): readonly Activity[] => useSyncExternalStore(subscribe, activities, activities);

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

/** Start one. The same id again starts it over (an older handle then does nothing). */
export function startActivity(id: string, label: string): ActivityHandle {
  const run = ++runs;
  set([...list.filter((a) => a.id !== id), { id, label, percent: null, hidden: false, run }]);
  const live = () => list.find((a) => a.run === run);
  return {
    update(o) {
      const now = live();
      if (!now) return;
      let percent = now.percent;
      if (o.percent === null) percent = null;
      else if (typeof o.percent === 'number' && Number.isFinite(o.percent))
        percent = Math.max(now.percent ?? 0, clamp(o.percent));
      const text = o.label ?? now.label;
      if (text === now.label && percent === now.percent) return;
      set(list.map((a) => (a === now ? { ...now, label: text, percent } : a)));
    },
    end() {
      const now = live();
      if (now) set(list.filter((a) => a !== now));
    },
  };
}

export function hideActivity(id: string): void {
  set(list.map((a) => (a.id === id ? { ...a, hidden: true } : a)));
}
/** The person asked for it again (tapped Update app): show the pill again. */
export function showActivity(id: string): void {
  if (list.some((a) => a.id === id && a.hidden)) set(list.map((a) => (a.id === id ? { ...a, hidden: false } : a)));
}
