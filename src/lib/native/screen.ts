// What is on screen, for the Android Back button and the in-app update: sheets (app/ui), and the few layers that
// keep their own state and are only found in the page.
import { ui } from '../../app/ui';
import { getTodayKey } from '../time/day';

const el = (sel: string) => document.querySelector<HTMLElement>(sel);
const lockShown = () => !!el('#lock-screen:not([hidden])');
const escape = (on: EventTarget = document) =>
  on.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

/** Something is open or being typed: a reload now would lose it. */
export function screenBusy(): boolean {
  const a = document.activeElement;
  return (
    ui.openNames().length > 0 ||
    !!el('#ck, #mw:not([hidden]), .ds-scrim.is-open, #sn-view:not([hidden]), #pd.open') ||
    !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'))
  );
}

/** One press of Back: close what is on top, else go Home, else leave the app. */
export function goBack(exit: () => void): void {
  // locked: nothing underneath may be touched
  if (lockShown()) return exit();
  if (el('#sn-view:not([hidden])')) return el('#sn-v-x')?.click();
  if (el('#ck')) return void escape(); // Later
  const welcome = el('#mw:not([hidden])');
  if (welcome) return void escape(welcome);
  if (el('.ds-scrim.is-open')) return void escape();
  // the "Your day" panel pulled down over Home or Water keeps its own state: Back closes it, not the app
  if (el('#pd.open')) return void el('#pd-close')?.click();
  const top = ui.openNames().at(-1);
  if (top) {
    escape(); // the sheet's own close; a sticky one ignores it
    // (checked in the same turn: closing changes ui at once)
    if (ui.openNames().at(-1) === top) ui.close(top);
    return;
  }
  if (ui.tab === 'settings') return ui.leaveSettings();
  const past = !!ui.day && ui.day !== getTodayKey();
  if (ui.tab !== 'home' || past) {
    ui.setDay(null);
    ui.setTab('home');
    window.scrollTo(0, 0);
    return;
  }
  exit();
}
