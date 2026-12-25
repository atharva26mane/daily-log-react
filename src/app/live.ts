// Live updates outside a tap (docs/LIVE-UPDATES.md): every screen shows the same thing as a fresh open, at once.
//   - back in the app (phone or tab shown again): read data and settings again and redraw everything, so a change
//     made meanwhile (a widget or notification button with the app closed, another tab) shows straight away;
//   - another tab of the website saved: read the change and redraw;
//   - the day turns at 4 AM (getTodayKey) while the app is open: redraw so Home, Water, rings and plans move to the
//     new day without waiting for the next minute tick. Midnight too: the date line, and the alerts of the coming morning.
// Everything goes through the store's one change (src/lib/storage/store.ts), so the widgets and the alarms follow too.
import { KEYS } from '../lib/storage/keys';
import { store } from '../lib/storage/store';
import { dateToKey, getTodayKey } from '../lib/time/day';

/** How often the day is checked while the app is open (the 4 AM turn shows within this). */
export const DAY_CHECK_MS = 30_000;

/** Start the resume, other-tab and day watchers. Returns the stop function. */
export function startLive(): () => void {
  const today = () => getTodayKey() + ' ' + dateToKey(new Date());
  let day = today();
  const dayCheck = (): void => {
    const now = today();
    if (now === day) return;
    day = now;
    store.reload('day', true);
  };
  const vis = (): void => {
    if (document.visibilityState !== 'visible') return;
    day = today();
    store.reload('resume', true);
  };
  const storage = (e: StorageEvent): void => {
    if (e.storageArea && e.storageArea !== localStorage) return;
    if (e.key === null || e.key === KEYS.data || e.key === KEYS.settings) store.reload('sync');
    else store.touch([e.key], 'sync');
  };
  document.addEventListener('visibilitychange', vis);
  window.addEventListener('storage', storage);
  const t = setInterval(dayCheck, DAY_CHECK_MS);
  return () => {
    document.removeEventListener('visibilitychange', vis);
    window.removeEventListener('storage', storage);
    clearInterval(t);
  };
}
