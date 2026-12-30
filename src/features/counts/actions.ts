// Saving for the Counters screen and the Home card. Every change starts from store.settings at click time.
import { setSettings } from '../../app/actions';
import { showToast } from '../../components/kit';
import { addTap, countLog, counterRemove, counters, undoTap, type CountLook, type Counter } from '../../lib/track/counters';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';

/** Saves one mark on today (the 4 AM day). Returns how to take exactly this mark back. */
export function tapMark(counterId: string, markIndex: number): (() => void) | null {
  const c = counters(store.settings).find((x) => x.id === counterId);
  const m = c?.marks[markIndex];
  if (!m) return null;
  const k = getTodayKey();
  const next = addTap(store.settings, counterId, m.id, k);
  const id = countLog(next)[k].at(-1)!.i;
  setSettings(next);
  return () => {
    const log = { ...countLog(store.settings) };
    if (!log[k]?.some((t) => t.i === id)) return;
    const rest = log[k].filter((t) => t.i !== id);
    if (rest.length) log[k] = rest;
    else delete log[k];
    setSettings({ ...store.settings, countLog: log });
  };
}

export function undoLast(counterId: string): void {
  setSettings(undoTap(store.settings, counterId, getTodayKey()));
}

export function setLook(counterId: string, look: CountLook): void {
  const list = counters(store.settings).map((c) => (c.id === counterId ? { ...c, look } : c));
  setSettings({ ...store.settings, counters: list });
}

/** Delete with Undo: the counter goes back to its place with all its marks. */
export function deleteCounter(id: string): void {
  const before = store.settings;
  const at = counters(before).findIndex((c) => c.id === id);
  if (at < 0) return;
  const gone: Counter = counters(before)[at];
  const taps = Object.entries(countLog(before)).map(([k, l]) => [k, l.filter((t) => t.c === id)] as const);
  setSettings(counterRemove(before, id));
  showToast('Deleted ' + gone.name, {
    icon: 'trash',
    action: 'Undo',
    onAction: () => {
      const now = store.settings;
      if (counters(now).some((c) => c.id === id)) return;
      const list = counters(now).slice();
      list.splice(at, 0, gone);
      const log = { ...countLog(now) };
      taps.forEach(([k, l]) => {
        if (l.length) log[k] = (log[k] || []).concat(l);
      });
      setSettings({ ...now, counters: list, countLog: log });
    },
  });
}
