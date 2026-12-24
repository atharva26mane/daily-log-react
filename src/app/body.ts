// Body classes the legacy CSS relies on (theme-*, has-tabs, hx-home / hx-water, text size, no-copy), and the design
// kit's <html data-theme data-mode> (old index.html at 87fa6e1: the head script and home-p2 `syncTheme`).
import { setPref } from './actions';
import { KEYS } from '../lib/storage/keys';
import { copyButtonOn } from '../lib/settings/settings';
import { lookOf, worldOf, type Look } from '../lib/settings/look';
import { lsGet } from '../lib/storage/local';
import { getTodayKey } from '../lib/time/day';

export type ThemeName = 'forest' | 'volcano' | 'himalaya';

export function readTheme(): ThemeName {
  const t = lsGet(KEYS.theme);
  return t === 'volcano' || t === 'himalaya' ? t : 'forest';
}

/** Set when a world crashed: the previous design shows until the app is opened again. */
let crashed = false;
/** How often the new look was turned back on after a crash (files that did not load are then loaded again). */
let tries = 0;
export function lookCrashed(): boolean {
  return crashed;
}
export function lookTries(): number {
  return tries;
}
export function setLookCrashed(on: boolean): void {
  if (crashed && !on) tries++;
  crashed = on;
  applyLook();
}
/** The look on show now: the saved choice, or the previous design after a crash. */
export function readLook(): Look {
  return crashed ? 'classic' : lookOf(lsGet(KEYS.look));
}
/**
 * The way out: opening the app with ?look=classic turns the previous design on (saved, so it stays after the next
 * start; Settings turns the new one back on). The address is cleaned, so a reload does not ask for it again.
 */
export function takeLookLink(): void {
  try {
    const q = new URLSearchParams(location.search);
    if (!q.has('look')) return;
    if (q.get('look') === 'classic') {
      setPref(KEYS.look, 'classic');
      // storage is full or blocked: at least until the app is opened again
      if (lsGet(KEYS.look) !== 'classic') crashed = true;
    }
    q.delete('look');
    const rest = q.toString();
    history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
  } catch {
    /* ignore */
  }
}
/** <html data-look data-world>: every living-worlds style hangs on these two, so the previous design is untouched. */
export function applyLook(): void {
  const h = document.documentElement;
  const look = readLook();
  h.setAttribute('data-look', look);
  if (look === 'worlds') h.setAttribute('data-world', worldOf(lsGet(KEYS.theme)));
  else h.removeAttribute('data-world');
}

export function applyBodyClasses(opts: { theme: ThemeName; view: 'home' | 'water' | null }) {
  const b = document.body;
  applyLook();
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

/** The kit's light / dark choice: light until someone picks dark (only Home and the tab bar were on the kit then). */
export function kitMode(): 'light' | 'dark' | 'device' {
  try {
    const p = JSON.parse(lsGet(KEYS.dsPrefs) || '{}') || {};
    return p.mode === 'dark' || p.mode === 'device' ? p.mode : 'light';
  } catch {
    return 'light';
  }
}

function bodyThemeName(): ThemeName {
  const c = document.body.classList;
  return c.contains('theme-volcano') ? 'volcano' : c.contains('theme-himalaya') ? 'himalaya' : 'forest';
}

/** Before the first frame: the kit's <html> attributes and the copy buttons' class (old settings-tab `drawCopy`). */
export function bootBody() {
  takeLookLink();
  startKitRoot();
  document.body.classList.toggle('no-copy', !copyButtonOn(lsGet(KEYS.copyBtn)));
}

let kitStarted = false;
/**
 * Puts data-theme / data-mode on <html> before the first frame (theme from the saved theme), then keeps data-theme
 * in step with the body's theme class, as the old page did.
 */
export function startKitRoot() {
  const h = document.documentElement;
  h.setAttribute('data-theme', readTheme());
  h.setAttribute('data-mode', kitMode());
  applyLook();
  if (kitStarted) return;
  kitStarted = true;
  const sync = () => {
    const t = bodyThemeName();
    if (h.getAttribute('data-theme') !== t) h.setAttribute('data-theme', t);
  };
  if (document.body.className) sync();
  if (typeof MutationObserver !== 'undefined')
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
