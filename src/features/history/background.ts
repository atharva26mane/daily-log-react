// History jobs that run while the app is open (not only on the History tab). Ports the renderMain wrap and the
// timers of the p5-history block (index.html ~10486-10501): `body.day-ro` on a view-only day, and `syncDoneLog`
// on every redraw, every 20 s, when the app hides and 1.5 s after start.
import { useEffect } from 'react';
import { useUi } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { canEdit, syncDoneLog } from '../../lib/history';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';

/** Saves SETTINGS.doneLog only when its content changed. */
export function runDoneLogSync(): boolean {
  const r = syncDoneLog(store.settings.todos, store.settings.doneLog, new Date());
  if (!r.changed) return false;
  store.settings.doneLog = r.next;
  store.saveSettings();
  return true;
}

export function useHistoryBackground() {
  const v = useStore().getVersion();
  const day = useUi().day;
  // The 30-day edit limit: older days are view only (the Home page draws the banner, the old CSS hides the add buttons).
  useEffect(() => {
    document.body.classList.toggle('day-ro', !canEdit(day || getTodayKey()));
  }, [day, v]);
  useEffect(() => {
    try {
      runDoneLogSync();
    } catch {
      /* ignore */
    }
  }, [v]);
  useEffect(() => {
    const safe = () => {
      try {
        runDoneLogSync();
      } catch {
        /* ignore */
      }
    };
    const t = setInterval(safe, 20000);
    const first = setTimeout(safe, 1500);
    const vis = () => {
      if (document.hidden) safe();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      clearTimeout(first);
      document.removeEventListener('visibilitychange', vis);
      document.body.classList.remove('day-ro');
    };
  }, []);
}
