// Body classes the legacy CSS relies on (theme-*, has-tabs, hx-home / hx-water, text size).
import { KEYS } from '../lib/storage/keys';
import { lsGet } from '../lib/storage/local';
import { getTodayKey } from '../lib/time/day';

export type ThemeName = 'forest' | 'volcano' | 'himalaya';

export function readTheme(): ThemeName {
  const t = lsGet(KEYS.theme);
  return t === 'volcano' || t === 'himalaya' ? t : 'forest';
}

export function applyBodyClasses(opts: { theme: ThemeName; view: 'home' | 'water' | null }) {
  const b = document.body;
  b.classList.add('has-tabs');
  ['theme-forest', 'theme-volcano', 'theme-himalaya'].forEach((c) => b.classList.remove(c));
  if (opts.theme !== 'forest') b.classList.add('theme-' + opts.theme);
  b.classList.toggle('hx-home', opts.view === 'home');
  b.classList.toggle('hx-water', opts.view === 'water');
  const ts = lsGet(KEYS.textSize) || '';
  if (ts) b.dataset.ts = ts;
  else delete b.dataset.ts;
}

/**
 * The view class for the tab: none on a past day (the today page shows the whole day then, body.hx-past), so a
 * late re-apply (the sheets mount after the first paint) does not hide a past day's cards.
 */
export function bodyView(tab: string, day: string | null, now: Date = new Date()): 'home' | 'water' | null {
  if (day && day !== getTodayKey(now)) return null;
  return tab === 'home' || tab === 'water' ? tab : null;
}
