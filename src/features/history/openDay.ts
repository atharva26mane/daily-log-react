// Open a day on the today page, and flash one of its entries. Ports `openDay` (index.html ~10373-10385).
import { ui } from '../../app/ui';
import { dayEntries } from '../../lib/history';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { homeBus } from '../today/homeBus';

/** Fired on window for an entry of today opened from History: History shows it (Home does not list today's). */
export const SHOW_TODAY_EVENT = 'dl:history-show-today';

/** Fired on window when History opens a water entry, so Home can unfold the water card (old `window.__waterOpen`). */
export const OPEN_ENTRY_EVENT = 'dl:history-open-entry';

function calm(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function openDay(key: string, id?: string | null) {
  if (id && key === getTodayKey() && ui.tab === 'history') {
    ui.setDay(null);
    window.dispatchEvent(new CustomEvent(SHOW_TODAY_EVENT, { detail: { id } }));
    setTimeout(() => flash('#p5-line .hist-row', id), 80);
    return;
  }
  ui.setDay(key === getTodayKey() ? null : key);
  if (id) {
    const f = dayEntries(store.data, key).filter((x) => x.id === id)[0];
    if (f && f.cat === 'water') {
      homeBus.setWaterOpen(key); // the cards may not be on screen yet to hear the event
      window.dispatchEvent(new CustomEvent(OPEN_ENTRY_EVENT, { detail: { day: key, id, water: true } }));
    }
  }
  if (ui.tab === 'history') ui.setTab('home');
  window.scrollTo(0, 0);
  if (id) setTimeout(() => flash('#cards-container .entry-item', id), 80);
}

/** Bring one entry's row into view and light it up for a moment. */
function flash(selector: string, id: string) {
  let li: HTMLElement | null = null;
  const rows = document.querySelectorAll<HTMLElement>(selector);
  for (let i = 0; i < rows.length; i++) if (rows[i].dataset.id === id) li = rows[i];
  if (!li) return;
  li.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  li.classList.add('p5-hit');
  const hit = li;
  setTimeout(() => hit.classList.remove('p5-hit'), 2600);
}
