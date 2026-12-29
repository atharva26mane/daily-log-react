// UI states of the PIN pad and the admin panel: accessible names, load errors, double-tap safety.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { AdminLayer } from '../../src/features/admin';
import { LockLayer } from '../../src/features/lock';
import { resetLockForTest, show } from '../../src/features/lock/controller';
import { fakeSupabase, type FakeCall, type Reply } from './fake-supabase';

const sb = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('../../src/lib/supabase/client', () => ({ getSupabase: () => sb.client }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const flush = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
const click = async (s: string) => {
  await act(async () => $(s).click());
  await flush();
};

async function mount(node: React.ReactNode) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(node));
}
async function openAdmin(admin: boolean, reply: (c: FakeCall) => Reply) {
  const f = fakeSupabase(reply);
  sb.client = f.client;
  cloud.me = { uid: 'me', admin } as typeof cloud.me;
  await mount(<AdminLayer />);
  await act(async () => ui.open('admin'));
  await flush();
  return f.calls;
}

afterEach(async () => {
  await act(async () => {
    ui.openNames().forEach((n) => ui.close(n));
    root.unmount();
  });
  document.body.innerHTML = '';
  cloud.me = null;
  resetLockForTest();
  localStorage.clear();
});

describe('PIN pad', () => {
  it('says how many digits are in, and keeps no draft', async () => {
    resetLockForTest();
    await mount(<LockLayer />);
    await act(async () => show('set1', 'Choose a 4-digit PIN'));
    await click('#lk-pad [data-k="4"]');
    expect($('#lk-dots').getAttribute('aria-label')).toBe('1 of 4 digits entered');
    expect(localStorage.length).toBe(0);
  });
});

describe('admin states', () => {
  it('a double tap on Approve saves once', async () => {
    const person = { id: 'p1', email: 'p@x.com', name: 'Pia', status: 'pending', ai_access: false };
    const calls = await openAdmin(true, (c) => (c.table === 'profiles' && c.op === 'select' ? { data: [person] } : {}));
    expect($('.adm-card').getAttribute('aria-label')).toBe('Pia');
    await act(async () => {
      $('[data-a="approve"]').click();
      $('[data-a="approve"]').click();
    });
    await flush();
    expect(calls.filter((c) => c.op === 'update').length).toBe(1);
  });

  it('says the load failed', async () => {
    await openAdmin(true, (c) => (c.table === 'profiles' ? { error: { message: 'x' } } : {}));
    expect($('#adm-list [role="alert"]').textContent).toBe('Could not load people. Try again.');
  });
});
