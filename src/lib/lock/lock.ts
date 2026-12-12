// App lock: a 4-digit PIN kept as PBKDF2-SHA-256 (150,000 rounds, 16-byte salt) in localStorage KEYS.lock =
// {on, salt, hash, iter, bio, fails, lockUntil, level}. Never in SETTINGS, never synced, never in the backup.
// Ports `LOCK_AFTER_MS`, `ITER`, `TRIES`, `BASE_WAIT_S`, `MAX_WAIT_S`, `read`, `valid`, `b64`, `unb64`, `derive`,
// `same`, `verify`, `create`, `waitMs`, `waitLeft`, `fmt`, `wrong` of the p5-lock block (index.html ~10676-10760).
// The `bio` flag is kept as the old code keeps it (copied on PIN change) but nothing reads it.
import type { LockState } from '../storage/types';

export const LOCK_AFTER_MS = 60000;
export const ITER = 150000;
export const TRIES = 5;
export const BASE_WAIT_S = 30;
export const MAX_WAIT_S = 3600;

/** Parse the stored value; anything that is not an object gives null. */
export function readLock(raw: string | null): Record<string, unknown> | null {
  try {
    const o: unknown = JSON.parse(raw || 'null');
    return o && typeof o === 'object' ? (o as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
export function validLock(o: unknown): o is LockState {
  if (!o || typeof o !== 'object') return false;
  const x = o as Record<string, unknown>;
  return x.on === true && typeof x.salt === 'string' && typeof x.hash === 'string' && (x.iter as number) > 0;
}
/** `cfg()`: the lock when it is on and well formed, else null. */
export function lockCfg(raw: string | null): LockState | null {
  const o = readLock(raw);
  return validLock(o) ? o : null;
}

export function b64(buf: ArrayBuffer | Uint8Array): string {
  const a = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s);
}
export function unb64(t: string): Uint8Array {
  const r = atob(t);
  const a = new Uint8Array(r.length);
  for (let i = 0; i < r.length; i++) a[i] = r.charCodeAt(i);
  return a;
}

/** WebCrypto, or null when the phone has none (then the lock cannot be turned on). */
export type Subtle = SubtleCrypto | null;

export async function derive(pin: string, salt: Uint8Array, iter: number, subtle: Subtle): Promise<string> {
  if (!subtle) throw new Error('no crypto');
  const k = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return b64(
    await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, k, 256),
  );
}
/** Constant-time string compare. */
export function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export async function verifyPin(pin: string, o: LockState, subtle: Subtle): Promise<boolean> {
  return same(await derive(pin, unb64(o.salt), o.iter, subtle), o.hash);
}
/** A new lock. `keep` = the old lock on a PIN change (its bio flag is copied). */
export async function createLock(
  pin: string,
  keep: LockState | null,
  subtle: Subtle,
  rand: (a: Uint8Array) => Uint8Array,
): Promise<LockState> {
  const salt = rand(new Uint8Array(16));
  const h = await derive(pin, salt, ITER, subtle);
  return {
    on: true,
    salt: b64(salt),
    hash: h,
    iter: ITER,
    bio: !!(keep && keep.bio),
    fails: 0,
    lockUntil: 0,
    level: 0,
  };
}

/** Every 5 wrong in a row starts a wait of 30 s, 60 s, 120 s ... doubling, capped at 1 hour. */
export function waitMs(level: number): number {
  return Math.min(BASE_WAIT_S * Math.pow(2, Math.max(0, level - 1)), MAX_WAIT_S) * 1000;
}
export function waitLeft(o: LockState | null, nowMs: number): number {
  return o && (o.lockUntil as number) > nowMs ? (o.lockUntil as number) - nowMs : 0;
}
/** ms -> "m:ss" (rounded up to the second) */
export function fmtWait(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
}
export function waitText(ms: number): string {
  return 'Too many tries. Try again in ' + fmtWait(ms);
}
export const TRY_AGAIN = 'You can try again.';

/** A wrong PIN: count it; the 5th starts a wait. Returns the lock to save and the message ('' while waiting). */
export function wrongPin(o: LockState, nowMs: number): { lock: LockState; msg: string; waiting: boolean } {
  const n: LockState = { ...o };
  n.fails = (n.fails || 0) + 1;
  if (n.fails >= TRIES) {
    n.level = (n.level || 0) + 1;
    n.fails = 0;
    n.lockUntil = nowMs + waitMs(n.level);
  }
  if ((n.lockUntil as number) > nowMs) return { lock: n, msg: '', waiting: true };
  const left = TRIES - n.fails;
  return {
    lock: n,
    msg: 'Wrong PIN. ' + left + (left === 1 ? ' try' : ' tries') + ' left before a wait.',
    waiting: false,
  };
}
/** A right PIN clears the counters. */
export function rightPin(o: LockState): LockState {
  return { ...o, fails: 0, level: 0, lockUntil: 0 };
}

/** Lock again when the app comes back after 60 s or more in the background (and a lock is set). */
export function lockOnResume(hiddenAt: number, nowMs: number, hasLock: boolean): boolean {
  return !!hiddenAt && nowMs - hiddenAt >= LOCK_AFTER_MS && hasLock;
}
