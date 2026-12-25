// jsdom render checks of the Snippets sheet, the Updates panel and the Home bell/strip feed (homeBus),
// with a fake Supabase client (rpc by function name).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { S as LB } from '../../src/features/friends/lbStore';
import { SnippetsLayer } from '../../src/features/snippets';
import { S } from '../../src/features/snippets/snStore';
import { homeBus } from '../../src/features/today';
import type { SnItem } from '../../src/lib/social/rpc';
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
  cloud.me = on ? { uid: 'u1', email: 'a@b.c', name: 'Atharva', status: 'approved', ai: false, admin: false } : null;
}

const NOW = new Date('2026-12-12T10:18:00');
const at = (minsAgo: number) => new Date(NOW.getTime() - minsAgo * 60000).toISOString();
const item = (id: string, o: Partial<SnItem> = {}): SnItem => ({
  id,
  group_id: 'g1',
  group_name: 'Hub',
  sender_name: 'Vedant',
  stamp: '12 DEC · 1.5 L',
  created_at: at(60),
  expires_at: new Date(NOW.getTime() + 23 * 3600000).toISOString(),
  mine: false,
  seen: false,
  views: 0,
  reacts: 0,
  last_react: null,
  my_kind: null,
  my_note: null,
  ...o,
});
const GROUPS = [
  { id: 'g1', name: 'Hub', code: 'ABC123', members: 7 },
  { id: 'g2', name: 'Family', code: 'FAM111', members: 1 },
];

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];
const flush = async () => {
  for (let i = 0; i < 6; i++) await act(async () => await Promise.resolve());
};

async function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<SnippetsLayer />));
  await flush();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic'); // these check the previous design
  ui.openNames().forEach((x) => ui.close(x));
  calls.length = 0;
  handlers = {};
  Object.assign(S, { view: 'tray', feed: [], groups: [], gid: 'all', loaded: false, sqlMissing: false, err: '' });
  Object.assign(S, { add: null, mine: null, fresh: {}, busy: false, ejected: {}, pend: {}, anim: 0, dirty: false });
  LB.me = { member: false };
  store.data = {};
  store.settings = {
    waterTarget: 2500,
    reminders: { custom: [{ id: 'r1', label: 'Stretch', time: '10:50', days: [], on: true }] },
  };
  store.emit();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  signIn(false);
  vi.useRealTimers();
});

describe('snippets', () => {
  it('signed out: the sheet asks to sign in and the strip says so', async () => {
    signIn(false);
    await mount();
    expect(homeBus.snippets.ready).toBe(false);
    await act(async () => ui.open('snippets', 'tray'));
    expect($('#sn-modal').classList.contains('open')).toBe(true);
    expect($('#sn-title').textContent).toBe('Snippets');
    expect($('#sn-body h3').textContent).toBe('Sign in first');
    expect($('#sn-back').hidden).toBe(true);
    // A reminder in 32 min counts on the bell.
    expect(homeBus.bell).toBe(1);
  });

  it('loads the feed: polaroids, chips, bell and strip counts', async () => {
    signIn(true);
    handlers.sn_feed = ok([
      item('a1'),
      item('a2', { seen: true, sender_name: 'Rutu' }),
      item('m1', { mine: true, views: 2, reacts: 1, last_react: at(5), stamp: null }),
    ]);
    handlers.lb_my_groups = ok(GROUPS);
    await mount();
    expect(homeBus.snippets).toMatchObject({ ready: true, loaded: true, groups: 2, unseen: 1 });
    expect(homeBus.bell).toBe(3); // 1 unseen + 1 new stamp + 1 reminder within the hour
    await act(async () => ui.open('snippets', 'tray'));
    await flush();
    expect($$('#sn-body .lb-chips button').map((b) => b.textContent)).toEqual(['All', 'Hub', 'Family']);
    expect($('#sn-camera svg')).not.toBeNull();
    const pols = $$('#sn-body .sn-pol');
    expect(pols.map((p) => p.className)).toEqual(['sn-pol st-new', 'sn-pol st-seen', 'sn-pol st-mine']);
    expect(pols[0].querySelector('.sn-tape')?.textContent).toBe('NEW');
    expect(pols[0].querySelector('.sn-ph')?.textContent).toBe('Shake to develop');
    expect(pols[2].querySelector('.sn-ph')?.textContent).toBe('Seen by 2');
    expect(pols[0].querySelector('.sn-cap small')?.textContent).toBe('Hub · 23 h left');
    expect($('#sn-body .sn-note').textContent).toBe(
      'Tap a Polaroid, then shake your phone to develop it. Once you close it, it is gone for you.',
    );
    // Opening an already opened one says so.
    const msgs: string[] = [];
    const off = onToast((m) => msgs.push(m));
    await act(async () => pols[1].click());
    off();
    expect(msgs).toContain('You already opened this one. Snippets open once');
  });

  it('shows the setup step when snippets.sql was not run', async () => {
    signIn(true);
    handlers.sn_feed = () => ({ data: null, error: { message: 'Could not find the function public.sn_feed' } });
    await mount();
    expect(homeBus.snippets.sqlMissing).toBe(true);
    await act(async () => ui.open('snippets', 'tray'));
    await flush();
    expect($('#sn-body h3').textContent).toBe('One setup step left');
  });

  it('updates panel: sections, marks seen, reminder opens Reminders', async () => {
    signIn(true);
    handlers.sn_feed = ok([item('a1'), item('m1', { mine: true, reacts: 2, last_react: at(5) })]);
    handlers.lb_my_groups = ok(GROUPS);
    await mount();
    await act(async () => ui.open('snippets', 'updates'));
    await flush();
    expect(ui.isOpen('snippets')).toBe(false);
    expect($('#sn-up').classList.contains('open')).toBe(true);
    expect($$('#sn-up-body .sn-up-h').map((h) => h.textContent)).toEqual([
      'New snippets',
      'On your snippets',
      'Reminders today',
    ]);
    expect($('#sn-up-body [data-open="a1"] .tx').textContent).toBe('Vedant shared a snippetHub · 23 h left');
    expect($('#sn-up-body [data-mine="m1"] .tx').textContent).toBe(
      '2 friends stamped your snippet5 min ago · tap to see',
    );
    expect($('#sn-up-body [data-rem]').className).toBe('sn-up-i new');
    expect(Number(localStorage.getItem('daily_log_sn_seen_v1'))).toBe(NOW.getTime());
    await act(async () => $('#sn-up-body [data-rem]').click());
    expect(ui.isOpen('snippets-up')).toBe(false);
    expect(ui.isOpen('reminders')).toBe(true);
  });

  it('groups view asks for a nickname first; add view with one group', async () => {
    signIn(true);
    handlers.sn_feed = ok([]);
    handlers.lb_my_groups = ok([GROUPS[0]]);
    await mount();
    await act(async () => ui.open('snippets', 'tray'));
    await flush();
    expect($('#sn-body .sn-empty h3').textContent).toBe('Nothing on the table');
    await act(async () => $('#sn-groups-btn').click());
    expect($('#sn-title').textContent).toBe('Groups');
    expect($('#sn-back').hidden).toBe(false);
    expect($('#sn-body .sn-cam b').textContent).toBe('Pick a nickname first');
    expect($('#sn-body .sn-gcard small').textContent).toBe('7 people · code ABC123');
    expect($('#sn-gname')).toBeNull();
    await act(async () => $('#sn-back').click());
    await act(async () => $('#sn-body [data-act="add"]').click());
    expect($('#sn-title').textContent).toBe('New snippet');
    expect($('#sn-body > .sn-note').textContent).toBe('Sending to Hub');
    expect($$('#sn-body .sn-pick button').map((b) => b.textContent)).toEqual(['Take a photo', 'From gallery']);
  });

  it('my snippet: who saw it and delete needs a second tap', async () => {
    signIn(true);
    const mine = item('m1', { mine: true, views: 1 });
    handlers.sn_feed = ok([mine]);
    handlers.lb_my_groups = ok([GROUPS[0]]);
    handlers.sn_open = ok('data:image/jpeg;base64,xx');
    handlers.sn_who = ok([
      { name: 'Vedant', viewed: true, viewed_at: at(3), kind: 'proud', note: 'nice' },
      { name: 'DJ', viewed: false, viewed_at: null, kind: null, note: null },
    ]);
    await mount();
    await act(async () => ui.open('snippets', 'tray'));
    await flush();
    await act(async () => $('#sn-body .sn-pol[data-sid="m1"]').click());
    await flush();
    expect($('#sn-title').textContent).toBe('Your snippet');
    expect($('#sn-mine-ph img').getAttribute('src')).toBe('data:image/jpeg;base64,xx');
    expect($$('#sn-who li').map((l) => l.textContent)).toEqual(['VedantProud of younice', 'DJNot yet']);
    const del = () => $('#sn-body [data-act="del"]');
    await act(async () => del().click());
    expect(del().textContent).toBe('Tap again to delete');
    expect(calls.some((c) => c[0] === 'sn_delete')).toBe(false);
    handlers.sn_feed = ok([]);
    await act(async () => del().click());
    await flush();
    expect(calls.find((c) => c[0] === 'sn_delete')?.[1]).toEqual({ p_id: 'm1' });
    expect($('#sn-title').textContent).toBe('Snippets');
  });
});
