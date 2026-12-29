// The sign-in gate's states: one tap at a time, login ran out, waiting for approval, error.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { AuthGate } from '../../src/features/auth/AuthGate';
import { KEYS } from '../../src/lib/storage/keys';
import type { GateState } from '../../src/lib/sync/cloud';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;

function show(gate: GateState) {
  cloud.gate = gate;
  act(() => root.render(<AuthGate />));
}
const el = (id: string) => host.querySelector<HTMLElement>('#' + id);
const tap = (id: string) => act(() => el(id)!.click());

beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

describe('sign-in gate states', () => {
  it('a double tap starts one sign-in and shows it as busy', () => {
    const go = vi.spyOn(cloud, 'signIn').mockReturnValue(new Promise(() => {}));
    show('signin');
    tap('auth-google');
    tap('auth-google');
    expect(go).toHaveBeenCalledTimes(1);
    expect(el('auth-google')!.getAttribute('aria-busy')).toBe('true');
    expect(el('auth-google')!.textContent).toBe('Continue with Google');
    // back from the Google page without signing in
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(el('auth-google')!.hasAttribute('aria-busy')).toBe(false);
  });

  it('says the sign-in ran out only when an account is still noted on the phone', () => {
    show('signin');
    expect(el('auth-expired')).toBeNull();
    localStorage.setItem(KEYS.uid, 'u1');
    show('signin');
    act(() => root.render(<AuthGate key="again" />));
    expect(el('auth-expired')!.textContent).toContain('still on this phone');
  });

  it('check again runs once, then says not approved yet', async () => {
    let done = () => {};
    const go = vi.spyOn(cloud, 'recheck').mockReturnValue(new Promise<void>((r) => (done = r)));
    show('pending');
    tap('auth-check');
    tap('auth-check');
    expect(go).toHaveBeenCalledTimes(1);
    expect(el('auth-still')).toBeNull();
    await act(async () => done());
    expect(el('auth-still')!.textContent).toBe('Not approved yet.');
    expect(el('auth-check')!.hasAttribute('aria-busy')).toBe(false);
  });

  it('sign out runs once and the error is announced with a retry', () => {
    const out = vi.spyOn(cloud, 'plainSignOut').mockReturnValue(new Promise(() => {}));
    const retry = vi.spyOn(cloud, 'retry').mockImplementation(() => {});
    show('blocked');
    tap('auth-out2');
    tap('auth-out2');
    expect(out).toHaveBeenCalledTimes(1);
    act(() => root.render(<AuthGate key="err" />));
    cloud.gate = 'error';
    act(() => root.render(<AuthGate key="err2" />));
    expect(el('auth-msg')!.getAttribute('role')).toBe('alert');
    tap('auth-retry');
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
