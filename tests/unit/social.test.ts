import { describe, expect, it } from 'vitest';
import * as rpc from '../../src/lib/social/rpc';
import type { RpcClient, SnItem, LbRow } from '../../src/lib/social/rpc';
import {
  ord,
  avatarOf,
  weekDayIndex,
  weekLine,
  dayScore,
  weekScore,
  usesMeds,
  submitSig,
  myRank,
  movedUpToast,
  boardCacheKey,
  cachedRows,
  boardError,
  heroGap,
  podium,
  listRows,
  weekBars,
  defaultNick,
  shownAs,
  checkNick,
  checkGroupName,
  checkGroupCode,
  joinErrorToast,
  leaveGlobalErrorToast,
} from '../../src/lib/social/leaderboard';
import type { ScoreCtx } from '../../src/lib/social/leaderboard';
import * as sn from '../../src/lib/social/snippets';
import { inviteSheet, inviteMeta, inviteJoinError } from '../../src/lib/social/invite';
import type { Entry } from '../../src/lib/storage/types';

const e = (cat: string, text: string, time = '09:00'): Entry => ({
  id: cat + text + time,
  text,
  cat,
  time,
  createdAt: 1,
});
const wt = (es: Entry[]) =>
  es.filter((x) => x.cat === 'water').reduce((s, x) => s + (+(x.text.match(/(\d+)\s*ml/) || [0, 0])[1] || 0), 0);

function fakeClient(result: { data: unknown; error: rpc.RpcError | null } = { data: null, error: null }) {
  const calls: [string, Record<string, unknown> | undefined][] = [];
  const c: RpcClient = {
    rpc(fn, args) {
      calls.push([fn, args]);
      return Promise.resolve(result);
    },
  };
  return { c, calls };
}

describe('rpc wrappers', () => {
  it('send the old argument names', async () => {
    const { c, calls } = fakeClient();
    await rpc.lbMe(c);
    await rpc.lbJoin(c, 'Ravi', true, false);
    await rpc.lbSubmit(c, '2026-12-07', 120, [60, 60], 0);
    await rpc.lbGlobal(c, '2026-12-07');
    await rpc.lbGroupBoard(c, 'g1', '2026-12-07');
    await rpc.lbCreateGroup(c, 'Hub');
    await rpc.lbJoinGroup(c, 'ABC123');
    await rpc.lbLeaveGroup(c, 'g1');
    await rpc.lbSetGlobal(c, false);
    await rpc.lbGroupPeek(c, 'ABC123');
    await rpc.snSend(c, 'g1', 'data:', '12 DEC');
    await rpc.snReact(c, 's1', '', '');
    await rpc.snOpen(c, 's1');
    await rpc.snDelete(c, 's1');
    expect(calls).toEqual([
      ['lb_me', undefined],
      ['lb_join', { p_nick: 'Ravi', p_anon: true, p_global: false }],
      ['lb_submit', { p_week: '2026-12-07', p_points: 120, p_daily: [60, 60], p_perfect: 0 }],
      ['lb_global', { p_week: '2026-12-07' }],
      ['lb_group_board', { p_group: 'g1', p_week: '2026-12-07' }],
      ['lb_create_group', { p_name: 'Hub' }],
      ['lb_join_group', { p_code: 'ABC123' }],
      ['lb_leave_group', { p_group: 'g1' }],
      ['lb_set_global', { p_global: false }],
      ['lb_group_peek', { p_code: 'ABC123' }],
      ['sn_send', { p_group: 'g1', p_img: 'data:', p_stamp: '12 DEC' }],
      ['sn_react', { p_id: 's1', p_kind: 'none', p_note: '' }],
      ['sn_open', { p_id: 's1' }],
      ['sn_delete', { p_id: 's1' }],
    ]);
  });
  it('pass data and error through', async () => {
    const { c } = fakeClient({ data: undefined, error: { message: 'function lb_me does not exist' } });
    const r = await rpc.lbMe(c);
    expect(r.data).toBeNull();
    expect(rpc.isMissingFn(r.error!.message)).toBe(true);
    expect(rpc.errMsg(null)).toBe('Something went wrong');
    expect(rpc.errMsg({ message: 'x' })).toBe('x');
  });
});

describe('leaderboard', () => {
  it('ordinals and avatars', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map((n) => n + ord(n)).join()).toBe(
      '1st,2nd,3rd,4th,11th,12th,13th,21st,22nd,23rd,101st,111th',
    );
    expect(avatarOf({ anon: true, name: 'x' })).toEqual({ anon: true });
    const a = avatarOf({ anon: false, name: ' ravi ' });
    expect(a).toMatchObject({ anon: false, letter: 'R' });
    expect(avatarOf({ anon: false, name: 'ravi' })).toEqual(a);
  });

  it('week line', () => {
    expect(weekDayIndex('2026-12-07')).toBe(0); // Monday
    expect(weekLine('2026-12-07')).toBe('This week. 6 days left, resets Monday');
    expect(weekLine('2026-12-12')).toBe('This week. 1 day left, resets Monday');
    expect(weekLine('2026-12-13')).toBe('This week. Last day, resets Monday');
  });

  it('day score weights the parts in use', () => {
    const data = {
      '2026-12-07': [
        e('water', 'water 2500ml'),
        e('food', 'a'),
        e('food', 'b'),
        e('food', 'c'),
        e('sleep', 'slept 23:00'),
      ],
      '2026-12-08': [e('water', 'water 1250ml'), e('food', 'a')],
    };
    const ctx: ScoreCtx = { data, todos: [], goal: 2500, waterTotal: wt };
    expect(dayScore('2026-12-07', false, ctx)).toBe(100);
    // (30*0.5 + 15*(1/3)) / 60 = 20/60
    expect(dayScore('2026-12-08', false, ctx)).toBe(33);
    // with medicines on and none logged: 100*60/75 = 80
    expect(dayScore('2026-12-07', true, ctx)).toBe(80);
    // to-dos due that day
    const ctx2: ScoreCtx = {
      ...ctx,
      todos: [
        { id: '1', text: 'a', when: 'today', due: '2026-12-08', time: '', done: true, created: 1 },
        { id: '2', text: 'b', when: 'today', due: '2026-12-08', time: '', done: false, created: 1 },
      ],
    };
    // (15 + 12.5 + 5) / 85
    expect(dayScore('2026-12-08', false, ctx2)).toBe(38);
    expect(usesMeds({ '2026-11-25': [e('medicines', 'pill')] }, '2026-12-08')).toBe(true);
    expect(usesMeds({ '2026-11-24': [e('medicines', 'pill')] }, '2026-12-08')).toBe(false);
  });

  it('week score from Monday to today', () => {
    const data = {
      '2026-12-07': [e('water', 'water 2500ml'), e('food', 'a'), e('food', 'b'), e('food', 'c'), e('sleep', 's')],
    };
    const w = weekScore('2026-12-09', { data, todos: [], goal: 2500, waterTotal: wt });
    expect(w).toEqual({ week: '2026-12-07', daily: [100, 0, 0], points: 100, perfect: 1 });
    expect(submitSig(w)).toBe('2026-12-07:100,0,0');
  });

  const row = (o: Partial<LbRow>): LbRow => ({
    rank: 1,
    name: 'A',
    anon: false,
    points: 100,
    daily: null,
    perfect: 0,
    is_me: false,
    ...o,
  });
  it('board helpers', () => {
    const rows = [
      row({ rank: 1, name: 'A', points: 300 }),
      row({ rank: 2, name: 'B', points: 250, is_me: true }),
      row({ rank: 3, name: 'C', points: 100 }),
    ];
    expect(myRank(rows)).toBe(2);
    expect(myRank(null)).toBeNull();
    expect(movedUpToast(3, 2)).toBe('You moved up to 2nd');
    expect(movedUpToast(2, 2)).toBeNull();
    expect(movedUpToast(null, 2)).toBeNull();
    expect(heroGap(rows)).toBe('51 points to pass A.');
    expect(heroGap([row({ is_me: true, points: 300 }), row({ rank: 2, points: 250 })])).toBe(
      'You are leading by 50 points. Keep it going.',
    );
    expect(heroGap([row({ is_me: true })])).toBe('You are the first one here. Invite a friend to compete.');
    expect(heroGap([row({})])).toBeNull();
    expect(podium(rows)!.map((p) => p.place)).toEqual([2, 1, 3]);
    expect(podium(rows.slice(0, 2))).toBeNull();
    expect(listRows(rows)).toEqual([]);
    expect(listRows(rows.slice(0, 2)).length).toBe(2);
    expect(weekBars([5, 50]).map((b) => b.height)).toEqual([14, 50, 14, 14, 14, 14, 14]);
    expect(weekBars(null)[0].off).toBe(true);
  });

  it('cache and errors', () => {
    expect(boardCacheKey('global', null)).toBe('global');
    expect(boardCacheKey('groups', 'x')).toBe('g:x');
    const cache = { global: { week: '2026-12-07', rows: [row({})] } };
    expect(cachedRows(cache, 'global', '2026-12-07')!.length).toBe(1);
    expect(cachedRows(cache, 'global', '2026-11-30')).toBeNull();
    expect(boardError(true, 'x')).toBe('No internet. Showing the last board you saw.');
    expect(boardError(false, 'function lb_global does not exist')).toBe(
      'Could not load the board. function lb_global does not exist (The leaderboard SQL has not been run yet.)',
    );
  });

  it('names and checks', () => {
    expect(defaultNick('  Ravi Kumar Singh the Third  ')).toBe('Ravi Kumar Singh the');
    expect(shownAs({ member: true, nickname: 'R', anonymous: true, in_global: true })).toBe('Anonymous');
    expect(shownAs({ member: false })).toBe('');
    expect(checkNick(' a ')).toBe('Nickname needs 2 to 20 letters');
    expect(checkNick('ab')).toBeNull();
    expect(checkGroupName('a')).toBe('Give the group a name');
    expect(checkGroupCode('ABC12')).toBe('The code has 6 letters');
    expect(checkGroupCode('ABC123')).toBeNull();
    expect(joinErrorToast('function x does not exist')).toBe('Leaderboard SQL not run yet');
    expect(joinErrorToast(undefined)).toBe('Something went wrong');
    expect(leaveGlobalErrorToast('does not exist')).toBe('Run the new leaderboard SQL first');
  });
});

describe('snippets', () => {
  const NOW = new Date(2026, 11, 12, 10, 0).getTime();
  const item = (o: Partial<SnItem>): SnItem => ({
    id: 'abc',
    group_id: 'g1',
    group_name: 'Hub',
    sender_name: 'Ravi',
    stamp: null,
    created_at: new Date(NOW - 3600000).toISOString(),
    expires_at: new Date(NOW + 23 * 3600000).toISOString(),
    mine: false,
    seen: false,
    views: 0,
    reacts: 0,
    last_react: null,
    my_kind: null,
    my_note: null,
    ...o,
  });

  it('left, age, tilt', () => {
    expect(sn.snLeft(item({}), NOW)).toBe('23 h left');
    expect(sn.snLeft(item({ expires_at: new Date(NOW + 30 * 60000).toISOString() }), NOW)).toBe('30 min left');
    expect(sn.snLeft(item({ expires_at: new Date(NOW).toISOString() }), NOW)).toBe('gone');
    expect(sn.snAge(item({}), NOW)).toBeCloseTo(1 / 24);
    expect(sn.snAge(item({ created_at: new Date(NOW + 1000).toISOString() }), NOW)).toBe(0);
    const t = sn.snTilt('abc');
    expect(t).toBeGreaterThanOrEqual(-2.8);
    expect(t).toBeLessThanOrEqual(2.8);
    // h = ((97*31+98)*31+99) % 997 step by step
    let h = 0;
    for (const ch of 'abc') h = (h * 31 + ch.charCodeAt(0)) % 997;
    expect(t).toBeCloseTo(((h % 9) - 4) * 0.7);
  });

  it('day stamp', () => {
    const d = new Date(2026, 11, 12, 10, 0);
    expect(sn.dayStamp(d, 0, null)).toBe('12 DEC');
    expect(sn.dayStamp(d, 1500, { done: 2, total: 5 })).toBe('12 DEC · 1.5 L · 2/5');
    expect(sn.dayStamp(d, 2000, { done: 0, total: 0 })).toBe('12 DEC · 2 L');
    expect(sn.dayStamp(d, 1460, null)).toBe('12 DEC · 1.5 L');
  });

  it('due soon reminders and badge', () => {
    const now = new Date(2026, 11, 12, 10, 0); // Saturday (6)
    const R = [
      { id: '1', label: 'Pill', time: '10:30', days: [], on: true },
      { id: '2', label: '', time: '13:05', days: [6], on: true },
      { id: '3', label: 'Sun', time: '12:00', days: [0], on: true },
      { id: '4', label: 'Past', time: '09:00', days: [], on: true },
      { id: '5', label: 'Off', time: '11:00', days: [], on: false },
    ];
    const ds = sn.dueSoon(R, now);
    expect(ds).toEqual([
      { label: 'Pill', time: '10:30', mins: 30, soon: true },
      { label: 'Reminder', time: '13:05', mins: 185, soon: false },
    ]);
    const feed = [
      item({ id: 'a' }),
      item({ id: 'b', seen: true }),
      item({ id: 'c', mine: true, last_react: new Date(NOW).toISOString() }),
      item({ id: 'd', mine: true, last_react: new Date(NOW - 7200000).toISOString() }),
    ];
    const c = sn.snCounts(feed, NOW - 3600000, ds);
    expect(c).toEqual({ un: 1, re: 1, rem: 2 });
    expect(sn.bellCount(c, ds)).toBe(3);
    expect(sn.snSeenAt('x')).toBe(0);
    expect(sn.snSeenAt(5)).toBe(5);
  });

  it('strip text', () => {
    const s = { viewingPastDay: false, ready: true, sqlMissing: false, groups: 1, loaded: true, unseen: 0 };
    expect(sn.stripView({ ...s, viewingPastDay: true })).toEqual({ hidden: true });
    expect(sn.stripView({ ...s, ready: false })).toMatchObject({ sub: 'Sign in to share moments' });
    expect(sn.stripView({ ...s, sqlMissing: true })).toMatchObject({ sub: 'One setup step is needed' });
    expect(sn.stripView({ ...s, groups: 0 })).toMatchObject({ sub: 'Make a group, then share a moment' });
    expect(sn.stripView({ ...s, unseen: 1 })).toMatchObject({ sub: '1 new from your friends', dot: 1 });
    expect(sn.stripView({ ...s, unseen: 3 })).toMatchObject({ sub: '3 new from your friends' });
    expect(sn.stripView(s)).toMatchObject({ sub: 'Share a moment with your group' });
    expect(sn.snTitle('add')).toBe('New snippet');
    expect(sn.snTitle('zzz')).toBe('Snippets');
    expect(sn.snSqlMissing('Could not find the function public.sn_feed')).toBe(true);
    expect(sn.snSqlMissing('JWT expired')).toBe(false);
  });

  it('polaroids, eject pick, fresh ids', () => {
    expect(sn.polaroid(item({ mine: true, views: 2 }), NOW)).toMatchObject({
      state: 'st-mine',
      label: 'Seen by 2',
      who: 'You',
      tape: false,
    });
    expect(sn.polaroid(item({ mine: true }), NOW).label).toBe('Not seen yet');
    expect(sn.polaroid(item({ seen: true }), NOW)).toMatchObject({ state: 'st-seen', label: 'Opened', icon: 'eye' });
    expect(sn.polaroid(item({}), NOW)).toMatchObject({
      state: 'st-new',
      label: 'Shake to develop',
      tape: true,
      sub: 'Hub · 23 h left',
      age: '0.04',
    });
    const list = ['a', 'b', 'c', 'd', 'e'].map((id) => item({ id }));
    expect(sn.ejectPick(list, { a: 1 }, {})).toEqual(['b', 'c', 'd']);
    expect(sn.ejectPick([item({ id: 'm', mine: true })], {}, { m: 1 })).toEqual(['m']);
    expect(sn.freshIds([item({ id: 'a' })], [item({ id: 'a' }), item({ id: 'b' })], true)).toEqual(['b']);
    expect(sn.freshIds([], [item({ id: 'b' })], false)).toEqual([]);
    expect(sn.snVisible(list.concat(item({ id: 'z', group_id: 'g2' })), 'g2').map((x) => x.id)).toEqual(['z']);
  });

  it('groups, who, send group', () => {
    expect(sn.groupLine({ members: 1, code: 'ABC123' })).toBe('1 person · code ABC123');
    expect(sn.groupLine({ members: 4, code: 'ABC123' })).toBe('4 people · code ABC123');
    expect(sn.pickSendGroup('g2', [{ id: 'g1' }, { id: 'g2' }])).toBe('g2');
    expect(sn.pickSendGroup('gx', [{ id: 'g1' }])).toBe('g1');
    expect(sn.pickSendGroup(null, [])).toBe('');
    expect(sn.whoRows([])).toBe('Nobody else is in this group yet.');
    expect(
      sn.whoRows([
        { name: 'A', viewed: true, viewed_at: null, kind: 'proud', note: 'yay' },
        { name: 'B', viewed: true, viewed_at: null, kind: null, note: null },
        { name: 'C', viewed: false, viewed_at: null, kind: 'weird', note: null },
      ]),
    ).toEqual([
      { name: 'A', kind: 'Proud of you', note: 'yay', status: null },
      { name: 'B', kind: null, note: null, status: 'Saw it' },
      { name: 'C', kind: null, note: null, status: null },
    ]);
    expect(sn.checkNewGroup(' a ')).toBe('Give the group a name');
    expect(sn.checkJoinCode('abc')).toBe('Type the 6 letter code');
    expect(sn.checkJoinCode('abcd')).toBeNull();
  });

  it('photo prep numbers', () => {
    expect(sn.photoCrop(1600, 1200)).toEqual({ s: 1200, sx: 200, sy: 0, size: 720 });
    expect(sn.photoCrop(500, 800)).toEqual({ s: 500, sx: 0, sy: 150, size: 500 });
    const qs: number[] = [];
    const out = sn.fitJpeg((q) => {
      qs.push(+q.toFixed(2));
      return 'x'.repeat(q > 0.5 ? 300000 : 100);
    });
    expect(out.length).toBe(100);
    expect(qs).toEqual([0.72, 0.64, 0.56, 0.48]);
    const qs2: number[] = [];
    sn.fitJpeg((q) => {
      qs2.push(+q.toFixed(2));
      return 'x'.repeat(300000);
    });
    expect(qs2[qs2.length - 1]).toBe(0.32); // stops once q <= 0.35
  });

  it('toasts', () => {
    expect(sn.sendToast({ error: { message: 'P0001: Group is full' } })).toBe('Group is full');
    expect(sn.sendToast({ error: {} })).toBe('Could not send');
    expect(sn.sendToast({ error: null })).toBe('Sent. It disappears in 24 hours');
    expect(sn.sendToast('offline')).toBe('Could not send. Check your connection');
    expect(sn.canOpen(item({ seen: true }), NOW)).toEqual({
      ok: false,
      toast: 'You already opened this one. Snippets open once',
      reload: false,
    });
    expect(sn.canOpen(item({ expires_at: new Date(NOW).toISOString() }), NOW)).toEqual({
      ok: false,
      toast: 'That snippet is gone',
      reload: true,
    });
    expect(sn.canOpen(item({}), NOW)).toEqual({ ok: true });
    expect(sn.openFailToast({ data: null, error: { message: 'x' } })).toBe('Could not open. Check your connection');
    expect(sn.openFailToast({ data: null, error: null })).toBe('That one was already opened or is gone');
    expect(sn.openFailToast({ data: 'data:', error: null })).toBeNull();
    expect(sn.noteToast('hi')).toBe('Stuck on the border');
    expect(sn.noteToast('')).toBe('Cleared');
    expect(sn.endHint('hidden')).toMatch(/^You left the app/);
    expect(sn.endHint('time')).toMatch(/^Time is up/);
    expect(sn.endHint('x')).toMatch(/^Closed/);
  });

  it('shake to develop', () => {
    let v: sn.DevState = { p: 0, e: 0, lx: null, ly: null, lz: null };
    v = sn.onMotion(v, { x: 0, y: 0, z: 9.8 });
    expect(v.e).toBe(0); // first reading only sets the last values
    v = sn.onMotion(v, { x: 10, y: 0, z: 9.8 });
    expect(v.e).toBeCloseTo(4);
    // a small shake under 2.5 energy does nothing
    expect(sn.devTick({ p: 0, e: 2, lx: 0, ly: 0, lz: 0 }, 16, false).p).toBe(0);
    // strong shake develops
    const t = sn.devTick({ p: 0, e: 20, lx: 0, ly: 0, lz: 0 }, 100, false);
    const e = 20 * (1 - 0.1 * 2.5);
    expect(t.e).toBeCloseTo(e);
    expect(t.p).toBeCloseTo(((e - 2.5) / 7) * 0.1 * 1.7);
    // holding the button: at least 0.85 push; dt capped at 0.1 s
    const h = sn.devTick({ p: 0, e: 0, lx: null, ly: null, lz: null }, 5000, true);
    expect(h.p).toBeCloseTo(0.85 * 0.1 * 1.7);
    // never past 1
    expect(sn.devTick({ p: 0.99, e: 100, lx: 0, ly: 0, lz: 0 }, 100, false).p).toBe(1);
    expect(sn.isDeveloped(0.98)).toBe(true);
    expect(sn.isDeveloped(0.97)).toBe(false);
    expect(sn.devLook(0.5, 30000)).toEqual({
      opacity: '0.5',
      filter: 'blur(7.0px) saturate(0.75)',
      haze: '0.44999999999999996',
      mark: '0.6',
      sep: '0.275',
    });
  });

  it('watermark', () => {
    const d = new Date(2026, 11, 12, 9, 5);
    expect(sn.watermark('Ravi K', null, null, d)).toBe('Ravi 09:05');
    expect(sn.watermark(null, null, 'a.b+c@x.com', d)).toBe('a.bcx.com 09:05');
    expect(sn.watermark(null, '!!!', null, d)).toBe('viewer 09:05');
    expect(sn.watermark(null, 'अमित शर्मा', null, d)).toBe('अमित 09:05');
  });

  it('updates panel', () => {
    expect(sn.snAgo(new Date(NOW - 10000).toISOString(), NOW)).toBe('1 min ago');
    expect(sn.snAgo(new Date(NOW - 150 * 60000).toISOString(), NOW)).toBe('3 h ago');
    expect(sn.inMins(40)).toBe('in 40 min');
    expect(sn.inMins(120)).toBe('in 2 h');
    expect(sn.inMins(125)).toBe('in 2 h 5 m');
    expect(sn.updatesPanel([], 0, [], NOW)).toEqual([]);
    const P = sn.updatesPanel(
      [
        item({ id: 'n' }),
        item({ id: 'm', mine: true, reacts: 1, last_react: new Date(NOW - 5 * 60000).toISOString() }),
      ],
      NOW - 3600000,
      [{ label: 'Pill', time: '10:30', mins: 30, soon: true }],
      NOW,
    );
    expect(P.map((s) => s.head)).toEqual(['New snippets', 'On your snippets', 'Reminders today']);
    expect(P[0].rows[0]).toMatchObject({ text: 'Ravi shared a snippet', small: 'Hub · 23 h left', isNew: true });
    expect(P[1].rows[0]).toMatchObject({
      text: '1 friend stamped your snippet',
      small: '5 min ago · tap to see',
      isNew: true,
    });
    expect(P[2].rows[0]).toMatchObject({ text: 'Pill', small: '10:30 · in 30 min', isNew: true });
  });
});

describe('invite sheet', () => {
  const peek = (o: Partial<rpc.LbPeek> = {}): rpc.LbPeek => ({
    id: 'g1',
    name: 'Hub',
    code: 'ABC123',
    members: 3,
    inviter: 'Ravi',
    joined: false,
    is_full: false,
    ...o,
  });
  const base = { code: 'ABC123', signedIn: true, approved: true, me: null, name: ' Asha Rao ' };
  it('states', () => {
    expect(inviteSheet({ ...base, signedIn: false, peek: null }).title).toBe('Sign in to see this invite');
    expect(inviteSheet({ ...base, approved: false, peek: null }).title).toBe('Waiting for approval');
    expect(
      inviteSheet({ ...base, peek: { data: null, error: { message: 'function lb_group_peek does not exist' } } }),
    ).toMatchObject({
      kind: 'error',
      text: 'The leaderboard SQL has not been updated yet.',
    });
    expect(inviteSheet({ ...base, peek: { data: null, error: {} } })).toMatchObject({ text: 'Try again in a moment.' });
    expect(inviteSheet({ ...base, peek: { data: [], error: null } })).toMatchObject({
      kind: 'invalid',
      text: 'The group code ABC123 was not found. Ask your friend for a new link.',
    });
    expect(inviteSheet({ ...base, peek: { data: [peek({ joined: true })], error: null } })).toMatchObject({
      kind: 'joined',
      title: 'You are already in Hub',
      meta: '3 members · weekly leaderboard',
    });
    expect(inviteSheet({ ...base, peek: { data: [peek({ is_full: true })], error: null } })).toMatchObject({
      title: 'Hub is full',
    });
    expect(inviteSheet({ ...base, peek: { data: [peek()], error: null } })).toEqual({
      kind: 'ask',
      title: 'Ravi invited you to Hub',
      meta: '3 members · weekly leaderboard',
      code: 'ABC123',
      joinAs: null,
      nickPrefill: 'Asha Rao',
    });
    expect(
      inviteSheet({
        ...base,
        me: { member: true, nickname: 'Asha', anonymous: false, in_global: true },
        peek: { data: [peek()], error: null },
      }),
    ).toMatchObject({ joinAs: 'Asha', nickPrefill: null });
    expect(inviteMeta(1)).toBe('1 member · weekly leaderboard');
    expect(inviteJoinError('offline')).toBe('Could not join. Try again');
    expect(inviteJoinError({})).toBe('Could not join');
    expect(inviteJoinError({ message: 'Group is full' })).toBe('Group is full');
  });
});
