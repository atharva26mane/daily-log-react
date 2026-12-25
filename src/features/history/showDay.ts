// Home's week strip: tap a day, History opens with that day picked (old `__p5.showDay(k)`: the calendar goes to
// that month and the day is selected, then #p5-day is scrolled into view). Old index.html at 87fa6e1, home-p2.
import { ui } from '../../app/ui';
import { getTodayKey, keyToDate } from '../../lib/time/day';
import { keep } from './keep';

function reduced(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function showHistoryDay(k: string) {
  const d = keyToDate(k);
  const t = keyToDate(getTodayKey());
  const thisMonth = d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth();
  keep.cal = thisMonth ? null : { y: d.getFullYear(), m: d.getMonth() };
  keep.sel = k;
  keep.selToday = k === getTodayKey();
  ui.pickTab('history');
  // the History tab may still be loading (its own file): wait for the day panel, then bring it into view
  let tries = 0;
  const look = () => {
    if (typeof document === 'undefined') return;
    const box = document.getElementById('p5-day');
    if (box && !box.hidden) {
      try {
        box.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
      } catch {
        /* ignore */
      }
      return;
    }
    if (++tries < 40) setTimeout(look, 60);
  };
  setTimeout(look, 60);
}
