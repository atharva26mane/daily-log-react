// Friends states: retry on a failed load, wrong code by the field, no double calls.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { FriendsLayer, showInvite } from '../../src/features/friends';
import { S } from '../../src/features/friends/lbStore';
import { shareGroup } from '../../src/features/friends/share';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Res = { data: unknown; error: { message: string } | null };
let res: Record<string, Res> = {};
let calls: string[] = [];
const fake = {
  rpc(fn: string) {
    calls.push(fn);
    return Promise.resolve(res[fn] || { data: null, error: null });
  },
};
const ok = (data: unknown): Res => ({ data, error: null });
const no = (message: string): Res => ({ data: null, error: { message } });
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const button = (label: string) =>
  Array.from(document.querySelectorAll('button')).find((b) => b.textContent === label) as HTMLButtonElement;
const flush = async () => {
  for (let i = 0; i < 8; i++) await act(async () => await Promise.resolve());
};
const openGroups = async () => {
  await act(async () => ui.open('friends'));
  await flush();
  await act(async () => $('#lb-seg [data-tab="groups"]').click());
  await flush();
};

let root: Root;
let host: HTMLDivElement;
beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic');
  ui.openNames().forEach((x) => ui.close(x));
  calls = [];
  res = { lb_me: ok({ member: true, nickname: 'Asha', anonymous: false, in_global: true }) };
  Object.assign(S, { me: { member: false }, groups: [], gid: null, rows: null, err: '', form: '', groupsErr: '' });
  (cloud as unknown as { sb: unknown }).sb = fake;
  cloud.me = { uid: 'u1', email: 'a@b.c', name: 'Asha', status: 'approved', ai: false, admin: false };
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<FriendsLayer />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  cloud.me = null;
});

describe('friends states', () => {
  it('offers Try again when the board does not load', async () => {
    res.lb_global = no('server is busy');
    await act(async () => ui.open('friends'));
    await flush();
    res.lb_global = ok([]);
    const before = calls.filter((c) => c === 'lb_global').length;
    await act(async () => button('Try again').click());
    await flush();
    expect(calls.filter((c) => c === 'lb_global').length).toBe(before + 1);
    expect(button('Try again')).toBeUndefined();
  });

  it('does not call a failed group load "no groups"', async () => {
    res.lb_my_groups = no('Failed to fetch');
    await openGroups();
    expect(document.body.textContent).toContain('No internet. Try again.');
    res.lb_my_groups = ok([]);
    await act(async () => button('Try again').click());
    await flush();
    expect(button('Try again')).toBeUndefined();
  });

  it('explains a wrong code by the field, and joins once on a double tap', async () => {
    res.lb_my_groups = ok([]);
    await openGroups();
    await act(async () => $('.lb-chips [data-form="join"]').click());
    res.lb_join_group = no('No group with that code');
    ($('#lb-gcode') as HTMLInputElement).value = 'ZZZ999';
    await act(async () => {
      $('#lb-gjoin').click();
      $('#lb-gjoin').click();
    });
    await flush();
    expect($('#lb-gcode-err').textContent).toBe('No group with that code');
    expect(calls.filter((c) => c === 'lb_join_group').length).toBe(1);
  });

  it('retries an invite that did not open', async () => {
    res.lb_group_peek = no('server is busy');
    await act(async () => showInvite('ABC123'));
    await flush();
    res.lb_group_peek = ok([]);
    await act(async () => button('Try again').click());
    await flush();
    expect($('#inv-body').textContent).toContain('This invite is not valid');
  });

  it('shares once on a double tap', async () => {
    let n = 0;
    Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.resolve(void n++) });
    await Promise.all([shareGroup({ name: 'A', code: 'ABC123' }), shareGroup({ name: 'A', code: 'ABC123' })]);
    expect(n).toBe(1);
    Reflect.deleteProperty(navigator, 'share');
  });
});
