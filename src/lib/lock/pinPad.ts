// The PIN screen as a state machine. Ports `show` titles, `checking`, `press`, `submit` and `lockNow`'s message of the
// p5-lock block (index.html ~10715-10790). The screen draws `title`, `msg` and the dots (`buf.length`).
import type { LockState } from '../storage/types';
import { createLock, rightPin, verifyPin, waitLeft, wrongPin, type Subtle } from './lock';

export type PinMode = 'unlock' | 'set1' | 'set2' | 'new1' | 'new2' | 'old-off' | 'old-change';

export const T_UNLOCK = 'Enter your PIN';
export const T_SET1 = 'Choose a 4-digit PIN';
export const T_SET2 = 'Type it again';
export const T_NEW1 = 'Choose a new PIN';
export const T_NEW2 = 'Type the new PIN again';
export const T_OLD_CHANGE = 'Enter your current PIN';
export const T_OLD_OFF = 'Enter your PIN to turn the lock off';
export const NO_MATCH = 'The two PINs did not match. Start again.';
export const NO_CRYPTO = 'This phone cannot check the PIN right now. Tap Forgot PIN to remove the lock.';
export const WENT_WRONG = 'Something went wrong. Try again.';
export const NO_CRYPTO_NOTE =
  'This phone cannot keep a PIN safely (WebCrypto is missing here), so the lock cannot be turned on.';

export interface PinState {
  mode: PinMode;
  buf: string;
  first: string;
  title: string;
  msg: string;
}

export function pinStart(mode: PinMode, title: string, msg = ''): PinState {
  return { mode, buf: '', first: '', title, msg };
}
/** `lockNow`: the unlock screen (with the no-crypto message when WebCrypto is missing). */
export function lockScreen(hasCrypto: boolean): PinState {
  return pinStart('unlock', T_UNLOCK, hasCrypto ? '' : NO_CRYPTO);
}
/** Modes that check a saved PIN (and so wait after too many tries). */
export function checking(mode: PinMode): boolean {
  return mode === 'unlock' || mode === 'old-off' || mode === 'old-change';
}

/** A key on the pad: a digit or 'del'. Returns the new state and whether 4 digits are in (then call `pinSubmit`). */
export function pinPress(
  s: PinState,
  k: string,
  lock: LockState | null,
  nowMs: number,
): { state: PinState; submit: boolean } {
  if (checking(s.mode) && waitLeft(lock, nowMs) > 0) return { state: s, submit: false };
  if (k === 'del') return { state: { ...s, buf: s.buf.slice(0, -1) }, submit: false };
  if (s.buf.length >= 4) return { state: s, submit: false };
  const buf = s.buf + k;
  return { state: { ...s, buf }, submit: buf.length === 4 };
}

export type PinAction = 'none' | 'unlock' | 'on' | 'changed' | 'off' | 'leave';
export interface PinResult {
  state: PinState;
  /** the lock to save; null = remove it; undefined = leave as is */
  lock?: LockState | null;
  action: PinAction;
  /** shake + buzz */
  bad: boolean;
  /** start the wait countdown */
  wait: boolean;
  toast: string | null;
}

export interface PinDeps {
  subtle: Subtle;
  rand: (a: Uint8Array) => Uint8Array;
  nowMs: number;
}

/** `submit()` with the 4 digits in `s.buf`. */
export async function pinSubmit(s: PinState, lock: LockState | null, d: PinDeps): Promise<PinResult> {
  const pin = s.buf;
  const r = (state: PinState, extra: Partial<PinResult> = {}): PinResult => ({
    state,
    action: 'none',
    bad: false,
    wait: false,
    toast: null,
    ...extra,
  });
  try {
    if (s.mode === 'set1') return r({ ...s, first: pin, buf: '', mode: 'set2', title: T_SET2, msg: '' });
    if (s.mode === 'set2' || s.mode === 'new2') {
      if (pin !== s.first) {
        const mode: PinMode = s.mode === 'set2' ? 'set1' : 'new1';
        return r({ mode, first: '', buf: '', title: mode === 'set1' ? T_SET1 : T_NEW1, msg: NO_MATCH }, { bad: true });
      }
      const keep = s.mode === 'new2' ? lock : null;
      const n = await createLock(pin, keep, d.subtle, d.rand);
      const on = s.mode === 'set2';
      return r(s, { lock: n, action: on ? 'on' : 'changed', toast: on ? 'Lock is on' : 'PIN changed' });
    }
    if (s.mode === 'new1') return r({ ...s, first: pin, buf: '', mode: 'new2', title: T_NEW2, msg: '' });
    if (!lock) return r(s, { action: 'leave' });
    if (!d.subtle) return r({ ...s, buf: '', msg: NO_CRYPTO });
    if (await verifyPin(pin, lock, d.subtle)) {
      const ok = rightPin(lock);
      if (s.mode === 'unlock') return r(s, { lock: ok, action: 'unlock' });
      if (s.mode === 'old-off') return r(s, { lock: null, action: 'off', toast: 'Lock is off' });
      return r({ mode: 'new1', buf: '', first: '', title: T_NEW1, msg: '' }, { lock: ok });
    }
    const w = wrongPin(lock, d.nowMs);
    return r({ ...s, buf: '', msg: w.msg }, { lock: w.lock, bad: true, wait: w.waiting });
  } catch {
    return r({ ...s, buf: '', msg: WENT_WRONG });
  }
}

/** Settings > Lock switch: turning on asks for a new PIN (only with WebCrypto); off asks for the PIN. */
export function switchLock(on: boolean, hasCrypto: boolean, lock: LockState | null): PinState | null {
  if (on) return hasCrypto ? pinStart('set1', T_SET1) : null;
  return lock ? pinStart('old-off', T_OLD_OFF) : null;
}
export function changePinStart(): PinState {
  return pinStart('old-change', T_OLD_CHANGE);
}
