import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { LockLayer } from '../../src/features/lock';
import { resetLockForTest } from '../../src/features/lock/controller';
import { createLock } from '../../src/lib/lock';
import { webcrypto } from 'node:crypto';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = 'daily_log_lock_v1';
let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const tap = (s: string) => act(async () => $(s).click());

beforeEach(async () => {
  localStorage.clear();
  const lock = await createLock('4827', null, webcrypto.subtle as unknown as SubtleCrypto, (a) =>
    webcrypto.getRandomValues(a),
  );
  localStorage.setItem(KEY, JSON.stringify(lock));
  cloud.gate = 'open';
  cloud.me = { uid: 'u1', email: 'e@x.com', name: 'E', status: 'approved', ai: false, admin: false };
  cloud.syncText = 'Synced';
  resetLockForTest();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<LockLayer />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  resetLockForTest();
});

describe('Forgot PIN with unsent entries', () => {
  it('keeps the lock, warns, and only a second confirm forces the sign-out', async () => {
    const out = vi.spyOn(cloud, 'signOut').mockImplementation(async (o) => (o?.force ? undefined : 'unsent'));
    await tap('#lk-forgot');
    await tap('#lk-fg-go');
    expect(localStorage.getItem(KEY)).not.toBeNull();
    expect($('#lock-screen').hidden).toBe(false);
    expect($('#lk-fg-warn').textContent).toContain('lost for good');
    expect(out).toHaveBeenCalledTimes(1);
    await tap('#lk-fg-go');
    expect(out).toHaveBeenLastCalledWith({ force: true });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('Cancel drops the warning and keeps the lock', async () => {
    const out = vi.spyOn(cloud, 'signOut').mockResolvedValue('unsent');
    await tap('#lk-forgot');
    await tap('#lk-fg-go');
    await tap('#lk-fg-no');
    await tap('#lk-forgot');
    expect($('#lk-fg-warn')).toBeNull();
    expect($('#lk-fg-go').textContent).toBe('Remove lock and sign out');
    expect(out).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(KEY)).not.toBeNull();
  });
});
