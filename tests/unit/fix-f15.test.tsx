// Snippets and leaderboard fixes: late replies, the 4 AM day, redraws keeping typed text, failed lb_me.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { FriendsLayer, showInvite } from '../../src/features/friends';
import { draw as lbDraw, loadBoard, S as LB } from '../../src/features/friends/lbStore';
import { SnippetsLayer } from '../../src/features/snippets';
import { draw as snDraw, S, stampNow } from '../../src/features/snippets/snStore';
import { openView, V } from '../../src/features/snippets/Viewer';
import type { SnItem } from '../../src/lib/social/rpc';
import { dueSoon } from '../../src/lib/social/snippets';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Reply = { data: unknown; error: { message: string } | null };
let handlers: Record<string, (a?: Record<string, unknown>) => Reply | Promise<Reply>> = {};
let calls: string[] = [];
const fake = {
  rpc(fn: string, args?: Record<string, unknown>) {
    calls.push(fn);
    return Promise.resolve(handlers[fn] ? handlers[fn](args) : { data: null, error: null });
  },
};
const ok = (data: unknown) => () => ({ data, error: null });
const later = () => {
  let done!: (data: unknown) => void;
  const p = new Promise<Reply>((r) => (done = (data) => r({ data, error: null })));
  return { p, done };
};

const NOW = new Date(2026, 11, 12, 10, 18);
const item = (o: Partial<SnItem> = {}): SnItem => ({
  id: 's1', group_id: 'g1', group_name: 'Hub', sender_name: 'Vedant', stamp: null,
  created_at: NOW.toISOString(), expires_at: new Date(2026, 11, 13).toISOString(),
  mine: false, seen: false, views: 0, reacts: 0, last_react: null, my_kind: null, my_note: null, ...o,
});
const row = (name: string) => ({ rank: 1, name, anon: false, points: 10, daily: [], perfect: 0, is_me: false });

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const flush = async () => {
  for (let i = 0; i < 8; i++) await act(async () => await Promise.resolve());
};
const mount = async (node: React.ReactNode) => {
  await act(async () => root.render(node));
  await flush();
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic');
  ui.openNames().forEach((x) => ui.close(x));
  handlers = {};
  calls = [];
  (cloud as unknown as { sb: unknown }).sb = fake;
  cloud.me = { uid: 'u1', email: 'a@b.c', name: 'A', status: 'approved', ai: false, admin: false };
  Object.assign(LB, { me: { member: false }, groups: [], tab: 'global', gid: null, rows: null, form: '', edit: false, meState: '' });
  Object.assign(S, { view: 'tray', feed: [], mine: null });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('f15', () => {
  it('a reply after the viewer was closed does not start the viewer', async () => {
    const d = later();
    handlers.sn_open = () => d.p;
    await mount(<SnippetsLayer />);
    const it1 = item();
    void openView(it1);
    void openView(it1);
    expect(calls.filter((c) => c === 'sn_open')).toHaveLength(1);
    await act(async () => $('#sn-v-x').click());
    d.done('data:image/jpeg;base64,x');
    await flush();
    expect(V.on).toBe(false);
    expect($('#sn-view').hidden).toBe(true);
    expect($('#sn-v-img').getAttribute('src')).toBeNull();
  });

  it('a late board for group A does not replace group B', async () => {
    const a = later();
    handlers.lb_group_board = (x) => (x?.p_group === 'A' ? a.p : { data: [row('bee')], error: null });
    Object.assign(LB, { me: { member: true, nickname: 'n', anonymous: false, in_global: true }, tab: 'groups', gid: 'A' });
    const first = loadBoard();
    LB.gid = 'B';
    await loadBoard();
    a.done([row('ay')]);
    await first;
    expect(LB.rows?.[0].name).toBe('bee');
  });

  it('stamp and reminder weekday follow the 4 AM day', () => {
    vi.setSystemTime(new Date(2026, 11, 13, 1, 0)); // Sunday 1 AM = Saturday's day
    expect(stampNow().startsWith('12 DEC')).toBe(true);
    const r = (days: number[]) => [{ id: '1', label: 'x', time: '02:00', days, on: true }];
    expect(dueSoon(r([6]), new Date())).toHaveLength(1);
    expect(dueSoon(r([0]), new Date())).toHaveLength(0);
  });

  it('"Your snippet" downloads the photo once across redraws', async () => {
    handlers.sn_open = ok('data:image/jpeg;base64,x');
    handlers.sn_who = ok([]);
    await mount(<SnippetsLayer />);
    await act(async () => ui.open('snippets', 'tray'));
    await flush();
    S.mine = item({ mine: true });
    S.view = 'mine';
    await act(async () => snDraw());
    await flush();
    await act(async () => snDraw());
    await flush();
    expect(calls.filter((c) => c === 'sn_open')).toHaveLength(1);
  });

  it('a redraw keeps the typed nickname', async () => {
    handlers.lb_me = ok({ member: false });
    await mount(<FriendsLayer />);
    await act(async () => ui.open('friends'));
    await flush();
    ($('#lb-nick') as HTMLInputElement).value = 'Typed';
    await act(async () => lbDraw());
    expect(($('#lb-nick') as HTMLInputElement).value).toBe('Typed');
  });

  it('failed lb_me shows retry, not the join form', async () => {
    handlers.lb_me = () => ({ data: null, error: { message: 'Failed to fetch' } });
    handlers.lb_group_peek = ok([{ id: 'g', name: 'Hub', code: 'ABC123', members: 2, inviter: 'V', joined: false, is_full: false }]);
    await mount(<FriendsLayer />);
    await act(async () => ui.open('friends'));
    await flush();
    expect($('#lb-nick')).toBeNull();
    expect($('#lb-me-retry')).not.toBeNull();
    await act(async () => void (await showInvite('ABC123')));
    await flush();
    expect($('#inv-nick')).toBeNull();
    handlers.lb_me = ok({ member: false });
    await act(async () => $('#lb-me-retry').click());
    await flush();
    expect($('#lb-nick')).not.toBeNull();
  });
});
