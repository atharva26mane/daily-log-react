// The lock screen's state and its DOM side effects (inert, blur, shake, buzz, countdown), ported from the p5-lock
// block (old index.html ~10676-10855): `show`, `setInert`, `lockNow`, `unlock`, `leaveSetup`, `bad`, `countdown`,
// `press`, `submit`, the Forgot PIN handlers and the visibilitychange rule. Every decision comes from src/lib/lock.
// One module-level store, so the full-screen PIN pad and the Settings > Lock sheet share it (the old code shared one
// closure), and a re-mount of the layer does not lock the app again.
import { cloud } from '../../app/cloud';
import { toast } from '../../components/toast';
import {
  accState,
  accView,
  FG_CHECKING,
  FG_RETRIES,
  FG_RETRY_MS,
  FG_UNKNOWN,
  forgotStep,
  lockCfg,
  lockOnResume,
  lockScreen,
  pinPress,
  pinStart,
  pinSubmit,
  checking,
  TRY_AGAIN,
  waitLeft,
  waitText,
  type PinMode,
  type PinState,
} from '../../lib/lock';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import type { LockState } from '../../lib/storage/types';
import { setPref } from '../../app/actions';

export interface LockUi {
  /** the full-screen #lock-screen shows */
  visible: boolean;
  /** locked at start / after the background (not a Settings setup) */
  locked: boolean;
  pin: PinState;
  /** the Forgot PIN? confirm card shows instead of the pad */
  confirm: boolean;
  fgMsg: string;
  /** Forgot PIN: entries have not reached the account, the next tap signs out and loses them */
  unsent: boolean;
  /** pad greyed out while a wait runs */
  padWait: boolean;
  /** bumped on each wrong PIN / mismatch: the screen shakes */
  bad: number;
  /** bumped when the saved lock changes: the Settings sheet redraws */
  rev: number;
}

// ---- storage and crypto (old `cfg`, `write`, `clear`, `subtle`)
export const cfg = (): LockState | null => lockCfg(lsGet(KEYS.lock));
const write = (o: LockState) => setPref(KEYS.lock, JSON.stringify(o));
const clear = () => setPref(KEYS.lock, null);
export function subtle(): SubtleCrypto | null {
  try {
    const c = window.crypto as Partial<Crypto> | undefined;
    return c && c.subtle && typeof c.getRandomValues === 'function' ? c.subtle : null;
  } catch {
    return null;
  }
}
const rand = (a: Uint8Array) => window.crypto.getRandomValues(a);

// ---- store
type Fn = () => void;
const subs = new Set<Fn>();
let st: LockUi | null = null;
let busy = false;
let fgBusy = false;
let ticker: ReturnType<typeof setInterval> | null = null;
let hiddenAt = 0;

function initial(): LockUi {
  const base: LockUi = {
    visible: false,
    locked: false,
    pin: pinStart('unlock', ''),
    confirm: false,
    fgMsg: '',
    unsent: false,
    padWait: false,
    bad: 0,
    rev: 0,
  };
  // The lock shows before anything else draws when one is set (old pre-script + `if (cfg()) lockNow()`).
  if (cfg()) return { ...base, visible: true, locked: true, pin: lockScreen(!!subtle()) };
  return base;
}
export function getLock(): LockUi {
  if (!st) st = initial();
  return st;
}
function set(p: Partial<LockUi>) {
  st = { ...getLock(), ...p };
  subs.forEach((f) => f());
}
export function subscribeLock(f: Fn) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}
const setPin = (p: Partial<PinState>) => set({ pin: { ...getLock().pin, ...p } });
const redraw = () => set({ rev: getLock().rev + 1 });

// ---- screen
function stopTicker() {
  if (ticker) clearInterval(ticker);
  ticker = null;
}
/** Old `countdown`: grey the pad and count down while a wait runs; "You can try again." at the end. */
export function countdown() {
  stopTicker();
  const left = checking(getLock().pin.mode) ? waitLeft(cfg(), Date.now()) : 0;
  set({ padWait: left > 0 });
  if (!left) return;
  setPin({ msg: waitText(left) });
  ticker = setInterval(() => {
    const l = waitLeft(cfg(), Date.now());
    if (l > 0) return setPin({ msg: waitText(l) });
    stopTicker();
    set({ padWait: false, pin: { ...getLock().pin, msg: TRY_AGAIN } });
  }, 250);
}
/** Old `show(m, title, msg)`. */
export function show(mode: PinMode, title: string, msg = '') {
  busy = false;
  set({ visible: true, confirm: false, unsent: false, pin: pinStart(mode, title, msg) });
  countdown();
}
/** Old `setInert`: everything on the page but the lock screen is made inert (timers keep running underneath). */
export function setInert(on: boolean) {
  const el = document.getElementById('lock-screen');
  Array.prototype.forEach.call(document.body.children, (c: Element) => {
    if (c === el || /^(SCRIPT|STYLE|LINK)$/.test(c.tagName)) return;
    if (on) {
      c.setAttribute('inert', '');
      c.setAttribute('data-lk-inert', '1');
    } else if (c.getAttribute('data-lk-inert')) {
      c.removeAttribute('inert');
      c.removeAttribute('data-lk-inert');
    }
  });
}
export function lockNow() {
  if (!cfg()) return;
  busy = false;
  set({ locked: true, visible: true, confirm: false, unsent: false, pin: lockScreen(!!subtle()) });
  countdown();
}
export function unlock() {
  stopTicker();
  set({ locked: false, visible: false, padWait: false });
}
/** Settings setup cancelled or finished: hide the pad and redraw the sheet. */
export function leaveSetup() {
  stopTicker();
  set({ visible: false, padWait: false, rev: getLock().rev + 1 });
}
function bad() {
  set({ bad: getLock().bad + 1 });
  try {
    if (navigator.vibrate) navigator.vibrate(20);
  } catch {
    /* ignore */
  }
}

async function submit() {
  busy = true;
  const s = getLock().pin;
  const r = await pinSubmit(s, cfg(), { subtle: subtle(), rand, nowMs: Date.now() });
  if (r.lock === null) clear();
  else if (r.lock) write(r.lock);
  if (r.action === 'unlock') unlock();
  else if (r.action === 'leave') leaveSetup();
  else if (r.action === 'on' || r.action === 'changed' || r.action === 'off') {
    leaveSetup();
    if (r.toast) toast(r.toast);
  } else {
    set({ pin: r.state });
    if (r.bad) bad();
    if (r.wait) countdown();
  }
  busy = false;
}

/** A pad key or a number key: a digit or 'del'. */
export function press(k: string) {
  const u = getLock();
  if (busy || !u.visible || u.confirm) return;
  const r = pinPress(u.pin, k, cfg(), Date.now());
  if (r.state !== u.pin) set({ pin: r.state });
  if (r.submit) return submit();
}

// ---- Settings > Lock
export function switchChanged(on: boolean) {
  redraw();
  if (on) {
    if (subtle()) show('set1', 'Choose a 4-digit PIN');
  } else if (cfg()) show('old-off', 'Enter your PIN to turn the lock off');
}
export const changePin = () => show('old-change', 'Enter your current PIN');

// ---- Forgot PIN
export const forgotOpen = () => set({ confirm: true, fgMsg: '', unsent: false });
export const forgotCancel = () => set({ confirm: false, unsent: false });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const account = () => accState(accView(cloud.gate, !!cloud.me, cloud.syncText, navigator.onLine !== false));

/** "Remove lock and sign out": look at the account first (wait up to 3 s if unsure), never guess. */
export async function forgotGo() {
  if (fgBusy) return;
  fgBusy = true;
  set({ fgMsg: '' });
  // the lock goes only after the sign-out went through (it wipes the lock key itself, then reloads)
  const removeLock = () => {
    clear();
    unlock();
    redraw();
  };
  try {
    if (getLock().unsent) {
      // second confirm, after the warning
      await cloud.signOut({ force: true });
      return removeLock();
    }
    let a = account();
    for (let i = 0; i < FG_RETRIES && a === 'unknown'; i++) {
      if (!i) set({ fgMsg: FG_CHECKING });
      await sleep(FG_RETRY_MS);
      a = account();
    }
    if (!getLock().confirm) return; // Cancel was tapped while we were checking
    const step = forgotStep(a);
    if (step.do === 'msg') return set({ fgMsg: step.msg });
    if (step.do === 'removeLock') {
      removeLock();
      return toast(step.toast);
    }
    // Signed in and synced: the real sign-out (pushes unsent changes, wipes this device, reloads). 'unsent':
    // nothing was wiped, so the lock stays and the card asks once more.
    if ((await cloud.signOut()) === 'unsent') return set({ unsent: true });
    removeLock();
  } catch {
    set({ fgMsg: FG_UNKNOWN });
  } finally {
    fgBusy = false;
  }
}

// ---- lock after 60 s in the background
export function onVisibility(hidden: boolean) {
  if (hidden) {
    hiddenAt = Date.now();
    return;
  }
  const was = hiddenAt;
  hiddenAt = 0;
  if (lockOnResume(was, Date.now(), !!cfg())) lockNow();
}

/** Tests only: forget the screen state (the next read looks at storage again). */
export function resetLockForTest() {
  stopTicker();
  st = null;
  busy = false;
  fgBusy = false;
  hiddenAt = 0;
}
