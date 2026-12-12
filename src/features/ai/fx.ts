// Small screen helpers shared by the + sheet, the Add entry sheet and the AI page.
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { vibrateIf } from '../../lib/settings/settings';

/** Old window.__fx.buzz / navigator.vibrate (does nothing when Settings > Vibration is off). */
export function buzz(p: number | number[]): void {
  try {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    const vib = nav && typeof nav.vibrate === 'function' ? nav.vibrate.bind(nav) : null;
    vibrateIf(lsGet(KEYS.haptics), vib, p);
  } catch {
    /* ignore */
  }
}

/** prefers-reduced-motion: reduce */
export function calm(): boolean {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}
