// @vitest-environment node
// Ports tests/rewards-lock-tests.js step C (lock rules C2-C10, C13/C14 decisions) as pure checks.
// Deferred to Phase 4: screen/inert/z-index (C4), Settings row place (C1), backup export (C2), restart timing (C4, C6),
// Forgot PIN sign-out flow with the real Sign out row (C11, C12), 390 px layout.
import { pbkdf2Sync, webcrypto } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { LockState } from '../../src/lib/storage/types';
import {
  FG_OFFLINE,
  FG_UNKNOWN,
  LOCK_AFTER_MS,
  NO_CRYPTO,
  T_NEW1,
  T_SET2,
  accState,
  createLock,
  fmtWait,
  forgotStep,
  lockCfg,
  lockOnResume,
  lockScreen,
  pinPress,
  pinStart,
  pinSubmit,
  same,
  switchLock,
  verifyPin,
  waitLeft,
  waitMs,
  waitText,
  wrongPin,
  type PinState,
} from '../../src/lib/lock';

const subtle = webcrypto.subtle as unknown as SubtleCrypto;
const rand = (a: Uint8Array) => webcrypto.getRandomValues(a);
const NOW = new Date(2026, 2, 10, 10, 0).getTime();
const PIN = '4827';
const deps = (nowMs = NOW) => ({ subtle, rand, nowMs });
const hashOf = (pin: string, o: LockState) =>
  pbkdf2Sync(pin, Buffer.from(o.salt, 'base64'), 150000, 32, 'sha256').toString('base64');

async function type(s: PinState, pin: string, lock: LockState | null, nowMs = NOW) {
  let st = s;
  for (const c of pin) {
    const r = pinPress(st, c, lock, nowMs);
    st = r.state;
    if (r.submit) return pinSubmit(st, lock, deps(nowMs));
  }
  throw new Error('not 4 digits');
}

describe('lock (rewards-lock-tests C)', () => {
  it('C2 turn on: PIN twice, PBKDF2-SHA-256 150000 rounds, exact fields', async () => {
    const s0 = switchLock(true, true, null) as PinState;
    expect(s0.title).toBe('Choose a 4-digit PIN');
    const r1 = await type(s0, PIN, null);
    expect(r1.state.title).toBe(T_SET2);
    const r2 = await type(r1.state, PIN, null);
    expect(r2.action).toBe('on');
    expect(r2.toast).toBe('Lock is on');
    const o = r2.lock as LockState;
    expect(Object.keys(o).sort()).toEqual(['bio', 'fails', 'hash', 'iter', 'level', 'lockUntil', 'on', 'salt']);
    expect(o).toMatchObject({ on: true, iter: 150000, fails: 0, level: 0, lockUntil: 0, bio: false });
    expect(Buffer.from(o.salt, 'base64')).toHaveLength(16);
    expect(Buffer.from(o.hash, 'base64')).toHaveLength(32);
    expect(hashOf(PIN, o)).toBe(o.hash);
    expect(JSON.stringify(o)).not.toContain(PIN);
  }, 20000);
  it('C3 a different second PIN: nothing saved, asks again', async () => {
    const r1 = await type(pinStart('set1', 'Choose a 4-digit PIN'), PIN, null);
    const r2 = await type(r1.state, '1111', null);
    expect(r2.lock).toBeUndefined();
    expect(r2.state.mode).toBe('set1');
    expect(r2.state.msg).toBe('The two PINs did not match. Start again.');
    expect(r2.bad).toBe(true);
  });
  it('C4 wrong PIN says tries left and counts; right PIN unlocks and resets', async () => {
    const lock = await createLock(PIN, null, subtle, rand);
    const w = await type(lockScreen(true), '0000', lock);
    expect(w.state.msg).toBe('Wrong PIN. 4 tries left before a wait.');
    expect(w.lock?.fails).toBe(1);
    const ok = await type(lockScreen(true), PIN, w.lock as LockState);
    expect(ok.action).toBe('unlock');
    expect(ok.lock?.fails).toBe(0);
  }, 20000);
  it('C5 waits double: 30 s, 60 s, 120 s; 4 wrong says 1 try left', () => {
    let o: LockState = { on: true, salt: 'x', hash: 'y', iter: 1, fails: 0, lockUntil: 0, level: 0 };
    let msg = '';
    for (let i = 0; i < 4; i++) ({ lock: o, msg } = wrongPin(o, NOW));
    expect(o.lockUntil).toBe(0);
    expect(msg).toBe('Wrong PIN. 1 try left before a wait.');
    const w = wrongPin(o, NOW);
    expect(w.waiting).toBe(true);
    expect(w.msg).toBe('');
    expect(w.lock).toMatchObject({ lockUntil: NOW + 30000, level: 1, fails: 0 });
    expect(waitText(waitLeft(w.lock, NOW))).toBe('Too many tries. Try again in 0:30');
    expect(waitMs(2)).toBe(60000);
    expect(waitMs(3)).toBe(120000);
    expect(waitMs(0)).toBe(30000);
  });
  it('C5/C6 during a wait the pad ignores keys in checking modes only', () => {
    const lock: LockState = { on: true, salt: 'x', hash: 'y', iter: 1, lockUntil: NOW + 1000, level: 1, fails: 0 };
    expect(pinPress(lockScreen(true), '1', lock, NOW).state.buf).toBe('');
    expect(pinPress(lockScreen(true), '1', lock, NOW + 1000).state.buf).toBe('1');
    expect(pinPress(pinStart('set1', 'x'), '1', lock, NOW).state.buf).toBe('1');
  });
  it('C7 the wait never goes over 1 hour', () => {
    const o: LockState = { on: true, salt: 'x', hash: 'y', iter: 1, fails: 4, lockUntil: 0, level: 11 };
    const w = wrongPin(o, NOW);
    expect(w.lock.lockUntil).toBe(NOW + 3600000);
    expect(w.lock.level).toBe(12);
    expect(fmtWait(waitLeft(w.lock, NOW))).toBe('60:00');
  });
  it('C9 locks after 60 s or more in the background, only with a lock', () => {
    expect(LOCK_AFTER_MS).toBe(60000);
    expect(lockOnResume(NOW, NOW + 59000, true)).toBe(false);
    expect(lockOnResume(NOW, NOW + 61000, true)).toBe(true);
    expect(lockOnResume(NOW, NOW + 300000, false)).toBe(false);
    expect(lockOnResume(0, NOW, true)).toBe(false);
  });
  it('C10 change PIN: old one first (wrong refused), then new twice; bio kept; turning off removes it', async () => {
    const lock = { ...(await createLock(PIN, null, subtle, rand)), bio: true };
    const bad = await type(pinStart('old-change', 'Enter your current PIN'), '9999', lock);
    expect(bad.state.msg).toMatch(/Wrong PIN/);
    const ok = await type(pinStart('old-change', 'Enter your current PIN'), PIN, lock);
    expect(ok.state.title).toBe(T_NEW1);
    const n1 = await type(ok.state, '1357', ok.lock as LockState);
    const n2 = await type(n1.state, '1357', ok.lock as LockState);
    expect(n2.action).toBe('changed');
    expect(n2.toast).toBe('PIN changed');
    const nl = n2.lock as LockState;
    expect(hashOf('1357', nl)).toBe(nl.hash);
    expect(nl.salt).not.toBe(lock.salt);
    expect(nl.bio).toBe(true);
    const off = await type(switchLock(false, true, nl) as PinState, '1357', nl);
    expect(off.action).toBe('off');
    expect(off.lock).toBeNull();
    expect(off.toast).toBe('Lock is off');
  }, 30000);
  it('no WebCrypto: cannot turn on; the unlock screen says so', async () => {
    expect(switchLock(true, false, null)).toBeNull();
    expect(lockScreen(false).msg).toBe(NO_CRYPTO);
    const lock: LockState = { on: true, salt: 'AAAA', hash: 'x', iter: 1 };
    const r = await pinSubmit({ ...lockScreen(false), buf: '1234' }, lock, { subtle: null, rand, nowMs: NOW });
    expect(r.state.msg).toBe(NO_CRYPTO);
  });
  it('no saved lock while checking: leave', async () => {
    const r = await pinSubmit({ ...lockScreen(true), buf: '1234' }, null, deps());
    expect(r.action).toBe('leave');
  });
  it('a crypto error says something went wrong', async () => {
    const lock: LockState = { on: true, salt: '***', hash: 'x', iter: 1 };
    const r = await pinSubmit({ ...lockScreen(true), buf: '1234' }, lock, deps());
    expect(r.state.msg).toBe('Something went wrong. Try again.');
  });
  it('stored value: only a valid "on" lock counts', () => {
    expect(lockCfg(null)).toBeNull();
    expect(lockCfg('junk')).toBeNull();
    expect(lockCfg(JSON.stringify({ on: false, salt: 'a', hash: 'b', iter: 1 }))).toBeNull();
    expect(lockCfg(JSON.stringify({ on: true, salt: 'a', hash: 'b', iter: 0 }))).toBeNull();
    expect(lockCfg(JSON.stringify({ on: true, salt: 'a', hash: 'b', iter: 5 }))).not.toBeNull();
  });
  it('pad: del, max 4 digits', () => {
    let s = pinPress(lockScreen(true), '1', null, NOW).state;
    s = pinPress(s, 'del', null, NOW).state;
    expect(s.buf).toBe('');
    expect(same('abc', 'abc')).toBe(true);
    expect(same('abc', 'abd')).toBe(false);
    expect(same('abc', 'ab')).toBe(false);
  });
  it('verify matches an outside-made hash', async () => {
    const salt = Buffer.alloc(16, 7);
    const o: LockState = {
      on: true,
      salt: salt.toString('base64'),
      hash: pbkdf2Sync(PIN, salt, 1000, 32, 'sha256').toString('base64'),
      iter: 1000,
    };
    expect(await verifyPin(PIN, o, subtle)).toBe(true);
    expect(await verifyPin('0000', o, subtle)).toBe(false);
  });
  it('C13/C14 Forgot PIN: account state decides', () => {
    expect(accState({ syncLabel: 'Synced', rowUsable: true, gateSignin: false })).toBe('synced');
    expect(accState({ syncLabel: 'Synced', rowUsable: false, gateSignin: false })).toBe('unknown');
    expect(accState({ syncLabel: ' Saving ', rowUsable: true, gateSignin: false })).toBe('unsynced');
    expect(accState({ syncLabel: '', rowUsable: false, gateSignin: true })).toBe('out');
    expect(accState({ syncLabel: null, rowUsable: false, gateSignin: false })).toBe('unknown');
    expect(forgotStep('unsynced')).toEqual({ do: 'msg', msg: FG_OFFLINE });
    expect(forgotStep('unknown')).toEqual({ do: 'msg', msg: FG_UNKNOWN });
    expect(forgotStep('out')).toEqual({ do: 'removeLock', toast: 'Lock removed' });
    expect(forgotStep('synced')).toEqual({ do: 'signOut' });
  });
});

describe('Forgot PIN: account view from the cloud state', () => {
  it('reads the label and Sign out row only when the app is open for a signed-in user', async () => {
    const { accView } = await import('../../src/lib/lock/forgot');
    expect(accView('open', true, 'Synced')).toEqual({ syncLabel: 'Synced', rowUsable: true, gateSignin: false });
    expect(accState(accView('open', true, 'Synced'))).toBe('synced');
    expect(accState(accView('open', true, 'Waiting for internet'))).toBe('unsynced');
    expect(accState(accView('signin', false, 'Synced'))).toBe('out');
    expect(accState(accView('loading', false, 'Synced'))).toBe('unknown');
    expect(accState(accView('open', false, 'Synced'))).toBe('unknown');
    // offline: never treated as synced, so Forgot PIN does not wipe the phone
    expect(accState(accView('open', true, 'Synced', false))).toBe('unsynced');
    expect(accState(accView('signin', false, 'Synced', false))).toBe('out');
  });
});
