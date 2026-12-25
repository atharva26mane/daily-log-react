// jsdom render checks of the leaderboard sheet ('friends') and the group invite sheet ('invite'),
// with a fake Supabase client (rpc by function name).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { FriendsLayer, showInvite } from '../../src/features/friends';
import { S } from '../../src/features/friends/lbStore';
import type { LbRow } from '../../src/lib/social/rpc';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Rpc = (args: Record<string, unknown> | undefined) => { data: unknown; error: { message: string } | null };
let handlers: Record<string, Rpc> = {};
const calls: Array<[string, Record<string, unknown> | undefined]> = [];
const fake = {
  rpc(fn: string, args?: Record<string, unknown>) {
    calls.push([fn, args]);
    const h = handlers[fn];
    return Promise.resolve(h ? h(args) : { data: null, error: null });
  },
};
const ok = (data: unknown) => () => ({ data, error: null });

function signIn(on: boolean) {
  (cloud as unknown as { sb: unknown }).sb = on ? fake : null;
  cloud.me = on
    ? { uid: 'u1', email: 'a@b.c', name: 'Atharva Mane', status: 'approved', ai: false, admin: false }
    : null;
}

const row = (rank: number, name: string, points: number, me = false): LbRow => ({
  rank,
  name,
  anon: false,
  points,
  daily: [80, 90, 70],
  perfect: 1,
  is_me: me,
});
const ROWS = [
  row(1, 'Vedant', 300),
  row(2, 'Rutu', 260),
  row(3, 'Hacker', 240, true),
  row(4, 'DJ', 200),
  row(5, 'Moizt', 120),
];

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];
const flush = async () => {
  for (let i = 0; i < 6; i++) await act(async () => await Promise.resolve());
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-12T10:18:00'));
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic'); // these check the previous design
  ui.openNames().forEach((x) => ui.close(x));
  calls.length = 0;
  handlers = {};
  Object.assign(S, {
    me: { member: false },
    groups: [],
    tab: 'global',
    gid: null,
    rows: null,
    loading: false,
    err: '',
  });
  Object.assign(S, { form: '', edit: false, segHidden: false, sure: '', busy: '' });
  store.data = {};
  store.settings = { name: 'Atharva Mane', waterTarget: 2500 };
  store.emit();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<FriendsLayer />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  signIn(false);
  vi.useRealTimers();
});

describe('leaderboard sheet', () => {
  it('asks to sign in first when signed out', async () => {
    signIn(false);
    await act(async () => ui.open('friends'));
    await flush();
    expect($('#lb-modal').classList.contains('open')).toBe(true);
    expect($('#lb-modal .sheet-title').textContent).toBe('Leaderboard');
    expect($('#lb-body .r5-card h3').textContent).toBe('Sign in first');
    expect($('#lb-week').textContent).toBe('This week. 1 day left, resets Monday');
  });

  it('shows the join form, checks the nickname and joins', async () => {
    signIn(true);
    handlers.lb_me = ok({ member: false });
    await act(async () => ui.open('friends'));
    await flush();
    expect($('#lb-seg').hidden).toBe(true);
    expect($('#lb-body h3').textContent).toBe('Compete with friends');
    expect(($('#lb-nick') as HTMLInputElement).value).toBe('Atharva Mane');
    expect(($('#lb-glob') as HTMLInputElement).checked).toBe(true);
    const msgs: string[] = [];
    const off = onToast((m) => msgs.push(m));
    ($('#lb-nick') as HTMLInputElement).value = 'A';
    await act(async () => $('#lb-save').click());
    expect(msgs).toContain('Nickname needs 2 to 20 letters');
    ($('#lb-nick') as HTMLInputElement).value = 'Hacker';
    handlers.lb_me = ok({ member: true, nickname: 'Hacker', anonymous: false, in_global: true });
    handlers.lb_global = ok(ROWS);
    await act(async () => $('#lb-save').click());
    await flush();
    off();
    expect(calls.find((c) => c[0] === 'lb_join')?.[1]).toEqual({ p_nick: 'Hacker', p_anon: false, p_global: true });
    expect(msgs).toContain('You are on the leaderboard');
    expect(JSON.parse(localStorage.getItem('daily_log_lb_me_v1') || '{}').nickname).toBe('Hacker');
    expect($('#lb-seg').hidden).toBe(false);
  });

  it('draws the board: hero, podium, list and footer', async () => {
    signIn(true);
    handlers.lb_me = ok({ member: true, nickname: 'Hacker', anonymous: false, in_global: true });
    handlers.lb_my_groups = ok([]);
    handlers.lb_global = ok(ROWS);
    await act(async () => ui.open('friends'));
    await flush();
    expect($('#lb-seg').dataset.active).toBe('global');
    expect($('#lb-seg [data-tab="global"]').getAttribute('aria-selected')).toBe('true');
    expect($('.lb-hero .lb-rank').textContent).toBe('3rd');
    expect($('.lb-gap').textContent).toBe('21 points to pass Rutu.');
    expect($$('.lb-spark i').length).toBe(7);
    expect($$('#lb-podium .lb-pod').map((p) => p.className)).toEqual(['lb-pod p2', 'lb-pod p1', 'lb-pod p3']);
    expect($('#lb-podium .p3 .lb-pn').textContent).toBe('Hacker (you)');
    expect($$('.lb-list .lb-row .lb-nm').map((n) => n.textContent)).toEqual(['DJ', 'Moizt']);
    expect($$('.lb-list .lb-row')[0].querySelectorAll('.lb-mini i.off').length).toBe(4);
    expect($('.lb-note').textContent).toBe('Shown as Hacker on the global board.');
    expect(JSON.parse(localStorage.getItem('daily_log_lb_cache_v1') || '{}').global.week).toBe('2026-12-07');
    // Leave global board needs a second tap.
    handlers.lb_set_global = ok(null);
    await act(async () => $('#lb-gl-off').click());
    expect($('#lb-gl-off').textContent).toBe('Tap again');
    expect(calls.some((c) => c[0] === 'lb_set_global')).toBe(false);
    await act(async () => $('#lb-gl-off').click());
    await flush();
    expect(calls.find((c) => c[0] === 'lb_set_global')?.[1]).toEqual({ p_global: false });
    expect($('#lb-gl-on').textContent).toBe('Join global board');
  });

  it('shows groups with code and Invite, and the new group form', async () => {
    signIn(true);
    handlers.lb_me = ok({ member: true, nickname: 'Hacker', anonymous: true, in_global: true });
    handlers.lb_my_groups = ok([{ id: 'g1', name: 'Hub Boys', code: 'ABC123', members: 7 }]);
    handlers.lb_global = ok(ROWS);
    handlers.lb_group_board = ok([]);
    await act(async () => ui.open('friends'));
    await flush();
    await act(async () => $('#lb-seg [data-tab="groups"]').click());
    await flush();
    expect($('.lb-chips [data-g="g1"]').className).toBe('ds-chip on');
    expect($('.lb-code').textContent).toContain('Code ABC123');
    expect($('.lb-code').textContent).toContain('7 members');
    expect($('#lb-body .r5-card p').textContent).toBe('Nobody has scored yet this week.');
    expect($$('.lb-note').at(-1)?.textContent).toBe('Shown as Anonymous in your groups.');
    await act(async () => $('.lb-chips [data-form="new"]').click());
    expect($('#lb-body h3').textContent).toBe('New group');
    const msgs: string[] = [];
    const off = onToast((m) => msgs.push(m));
    await act(async () => $('#lb-gcreate').click());
    off();
    expect(msgs).toContain('Give the group a name');
  });
});

describe('group invite sheet', () => {
  it('asks to sign in when signed out', async () => {
    signIn(false);
    await act(async () => showInvite('ABC123'));
    expect($('#inv-modal').classList.contains('open')).toBe(true);
    expect($('#inv-body h3').textContent).toBe('Sign in to see this invite');
    await act(async () => $('#inv-no').click());
    expect($('#inv-modal').classList.contains('open')).toBe(false);
  });

  it('joins a group with a nickname, then opens the group board', async () => {
    signIn(true);
    localStorage.setItem('daily_log_pending_join_v1', 'ABC123');
    handlers.lb_group_peek = ok([
      { id: 'g1', name: 'Hub Boys', code: 'ABC123', members: 6, inviter: 'Vedant', joined: false, is_full: false },
    ]);
    handlers.lb_me = ok({ member: false });
    await act(async () => showInvite('ABC123'));
    await flush();
    expect($('#inv-body h3').textContent).toBe('Vedant invited you to Hub Boys');
    expect($('.inv-meta').textContent).toBe('6 members · weekly leaderboard');
    expect(($('#inv-nick') as HTMLInputElement).value).toBe('Atharva Mane');
    expect($('#inv-no').textContent).toBe('Not now');
    handlers.lb_join_group = ok([{ id: 'g1', name: 'Hub Boys', code: 'ABC123', members: 7 }]);
    handlers.lb_my_groups = ok([{ id: 'g1', name: 'Hub Boys', code: 'ABC123', members: 7 }]);
    const msgs: string[] = [];
    const off = onToast((m) => msgs.push(m));
    await act(async () => $('#inv-yes').click());
    handlers.lb_me = ok({ member: true, nickname: 'Atharva', anonymous: false, in_global: false });
    await flush();
    off();
    expect(calls.find((c) => c[0] === 'lb_join')?.[1]).toEqual({
      p_nick: 'Atharva Mane',
      p_anon: false,
      p_global: false,
    });
    expect(calls.find((c) => c[0] === 'lb_join_group')?.[1]).toEqual({ p_code: 'ABC123' });
    expect(msgs).toContain('You joined the group');
    expect(localStorage.getItem('daily_log_pending_join_v1')).toBeNull();
    expect(ui.isOpen('invite')).toBe(false);
    expect(ui.isOpen('friends')).toBe(true);
    expect(S.tab).toBe('groups');
  });

  it('says when the code is not valid and forgets it', async () => {
    signIn(true);
    localStorage.setItem('daily_log_pending_join_v1', 'ZZZ999');
    handlers.lb_group_peek = ok([]);
    await act(async () => showInvite('ZZZ999'));
    await flush();
    expect($('#inv-body h3').textContent).toBe('This invite is not valid');
    expect(localStorage.getItem('daily_log_pending_join_v1')).toBeNull();
  });
});
