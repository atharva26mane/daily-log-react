// Website alerts schedule: the next alerts go to the Supabase `reminders` table (old pushSchedule, web branch).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WEB_SCHED_DEBOUNCE_MS, createWebSchedule, schedRows } from '../../src/lib/reminders/webSchedule';
import type { ScheduleItem } from '../../src/lib/reminders/schedule';
import { fakeDb } from './fake-sched-db';

const T0 = Date.UTC(2026, 11, 12, 4, 48); // 2026-12-12 10:18 IST
const item = (min: number, title = 'Time for water', tag = 'water'): ScheduleItem => ({
  at: T0 + min * 60000,
  title,
  body: 'About 250 ml now.',
  tag,
});

function setup(o: { approved?: boolean; alerts?: boolean; signedIn?: boolean; db?: ReturnType<typeof fakeDb> } = {}) {
  const f = o.db ?? fakeDb();
  const state = {
    list: [item(30), item(90, 'Call mom', 'c5')],
    alerts: o.alerts ?? true,
    me: o.signedIn === false ? null : { uid: 'u1', status: o.approved === false ? 'pending' : 'approved' },
  };
  const schedule = vi.fn(() => state.list);
  const w = createWebSchedule({
    db: () => f.db,
    me: () => state.me,
    alertsHere: () => state.alerts,
    schedule,
  });
  return { w, calls: f.calls, state, schedule };
}

describe('schedRows', () => {
  it('maps each alert to a sched row with an ISO due time', () => {
    expect(schedRows('u1', [item(30)])).toEqual([
      {
        user_id: 'u1',
        kind: 'sched',
        due_at: '2026-12-12T05:18:00.000Z',
        title: 'Time for water',
        body: 'About 250 ml now.',
        tag: 'water',
      },
    ]);
  });
});

describe('createWebSchedule', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('deletes the unsent sched rows of this user, then inserts the new ones', async () => {
    const t = setup();
    await t.w.push();
    expect(t.calls).toHaveLength(2);
    expect(t.calls[0]).toMatchObject({
      op: 'delete',
      table: 'reminders',
      eq: [
        ['user_id', 'u1'],
        ['kind', 'sched'],
        ['sent', false],
      ],
    });
    expect(t.calls[1].op).toBe('insert');
    expect(t.calls[1].table).toBe('reminders');
    expect(t.calls[1].rows).toEqual(schedRows('u1', t.state.list));
  });

  it('skips a send when the schedule did not change (signature)', async () => {
    const t = setup();
    await t.w.push();
    await t.w.push();
    expect(t.calls).toHaveLength(2);
    t.state.list = [item(45)];
    await t.w.push();
    expect(t.calls).toHaveLength(4);
  });

  it('an empty schedule only deletes', async () => {
    const t = setup();
    t.state.list = [];
    await t.w.push();
    expect(t.calls.map((c) => c.op)).toEqual(['delete']);
  });

  it('a failed delete does not insert and tries again next time', async () => {
    const f = fakeDb({ delete: true });
    const t = setup({ db: f });
    await t.w.push();
    await t.w.push();
    expect(t.calls.map((c) => c.op)).toEqual(['delete', 'delete']);
  });

  it('a failed insert is sent again next time', async () => {
    const f = fakeDb({ insert: true });
    const t = setup({ db: f });
    await t.w.push();
    await t.w.push();
    expect(t.calls.map((c) => c.op)).toEqual(['delete', 'insert', 'delete', 'insert']);
  });

  it('not approved, not signed in, or alerts off here: nothing is sent and the schedule is not built', async () => {
    for (const o of [{ approved: false }, { signedIn: false }, { alerts: false }]) {
      const t = setup(o);
      await t.w.push();
      t.w.soon();
      await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS);
      expect(t.calls).toEqual([]);
      expect(t.schedule).not.toHaveBeenCalled();
    }
  });

  it('soon() waits 4 s after the last call', async () => {
    const t = setup();
    t.w.soon();
    await vi.advanceTimersByTimeAsync(3000);
    t.w.soon();
    await vi.advanceTimersByTimeAsync(3999);
    expect(t.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.calls.map((c) => c.op)).toEqual(['delete', 'insert']);
  });

  it('schedSoon() forgets the last signature, so the same schedule is sent again', async () => {
    const t = setup();
    await t.w.push();
    t.w.soon();
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS);
    expect(t.calls).toHaveLength(2);
    t.w.schedSoon();
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS);
    expect(t.calls).toHaveLength(4);
  });

  it('pushFresh() (alerts just turned on) sends at once even when unchanged', async () => {
    const t = setup();
    await t.w.push();
    await t.w.pushFresh();
    expect(t.calls).toHaveLength(4);
  });

  it('hidden sends at once (and cancels the wait); visible waits 4 s', async () => {
    const t = setup();
    t.w.soon();
    t.w.onVisibility(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS);
    expect(t.calls).toHaveLength(2);
    t.state.list = [item(10)];
    t.w.onVisibility(false);
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS - 1);
    expect(t.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.calls).toHaveLength(4);
  });

  it('stop() cancels a waiting send', async () => {
    const t = setup();
    t.w.soon();
    t.w.stop();
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS);
    expect(t.calls).toEqual([]);
  });

  it('no Supabase client: nothing', async () => {
    const w = createWebSchedule({
      db: () => null,
      me: () => ({ uid: 'u1', status: 'approved' }),
      alertsHere: () => true,
      schedule: () => [item(5)],
    });
    await expect(w.push()).resolves.toBeUndefined();
  });
});
