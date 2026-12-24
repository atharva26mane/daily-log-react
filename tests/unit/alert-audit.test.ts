// Every kind of alert is set, changed and dropped with its source (the notification audit).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNative, currentSchedule, SCHED_DEBOUNCE_MS, type NativeDeps, type Notes } from '../../src/app/native';
import { buildSchedule, liveSources, PHONE_MAX } from '../../src/lib/reminders/schedule';
import { getWaterTotal } from '../../src/lib/water/amount';
import { store } from '../../src/lib/storage/store';
import type { Settings } from '../../src/lib/storage/types';

const THU = new Date(2026, 11, 10, 10, 0); // Thursday
const ms = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const S = (x: unknown) =>
  ({ reminders: { water: { on: false }, custom: [] }, ...(x as object) }) as unknown as Settings;
const rem = (id: string, time: string, days: number[] = [], x = {}) => ({ id, label: id, time, days, on: true, ...x });
const custom = (...c: unknown[]) => S({ reminders: { water: { on: false }, custom: c } });
const build = (settings: Settings, now: Date, phone = true) =>
  buildSchedule({ now, settings, data: {}, phone, ctx: { wake: 390, bed: 1380 } as never });

describe('the list the phone gets', () => {
  it('a Monday reminder and medicine are set on Thursday, once, at the next Monday', () => {
    const s = custom(
      rem('a', '09:00', [1]),
      rem('m', '13:20', [1], { meal: { meal: 'lunch', rel: 'after', gap: 20 } }),
    );
    (s as { meds?: unknown }).meds = [{ id: 'd', name: 'D', times: ['08:00'], days: [1], on: true }];
    expect(build(s, THU).map((x) => [x.tag, x.at])).toEqual([
      ['md-0800', ms(14, 8)],
      ['ca', ms(14, 9)],
      ['cm', ms(14, 13, 20)],
    ]);
    expect(build(s, THU, false)).toEqual([]); // the website keeps its 24 hours
  });
  it('a daily one is not doubled', () => {
    expect(build(custom(rem('a', '18:00')), THU).map((x) => x.at)).toEqual([ms(10, 18)]);
  });
  it("a dated to-do three days ahead is set, and tomorrow's every-day to-do", () => {
    const l = build(
      S({
        todos: [{ id: 'x', text: 'bank', due: '2026-12-13', time: '11:00', done: false }],
        todoDaily: [{ id: 'r', text: 'read', time: '20:00' }],
      }),
      THU,
    );
    expect(l.map((x) => [x.tag, x.at])).toEqual([
      ['tdr', ms(11, 20)],
      ['tx', ms(13, 11)],
    ]);
  });
  it('more than 14 alerts are all sent', () => {
    const many = Array.from({ length: 20 }, (_, k) => rem('r' + k, '23:' + String(10 + k)));
    expect(build(custom(...many), THU)).toHaveLength(20);
    expect(PHONE_MAX).toBeGreaterThan(60);
  });
  it('opening the app in the last minute before a reminder does not take it away', () => {
    for (const phone of [true, false])
      expect(build(custom(rem('a', '10:00')), new Date(2026, 11, 10, 9, 59, 20), phone)[0].at).toBe(ms(10, 10));
  });
  it('a ticked dose no longer counts as open, so its snooze goes', () => {
    const s = S({ meds: [{ id: 'd', name: 'D', times: ['09:00', '21:00'], days: [], on: true }] });
    expect(liveSources(s, THU)).toHaveLength(2);
    (s as { medLog?: unknown }).medLog = { '2026-12-10': { 'd@09:00': 5 } };
    expect(liveSources(s, THU).map((x) => x.split(':')[0])).toEqual(['md-2100']);
  });
});

describe('sent to the phone', () => {
  let stop: (() => void) | null = null;
  let sent: { json: string; live?: string; off?: boolean }[];
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(THU);
    localStorage.clear();
    localStorage.setItem('daily_log_push_v1', '1');
    store.data = {};
    sent = [];
  });
  afterEach(() => {
    stop?.();
    vi.useRealTimers();
  });
  function run(pending = '[]') {
    const ok = async () => {};
    const api = createNative({
      widget: { update: ok, secure: ok, info: ok, takePending: async () => ({ ml: 0, list: pending }) },
      wp2: {
        info: async () => ({ level: 6 }),
        update: ok,
        takeSignals: async () => ({ list: '[]' }),
        setReminders: async (o: { json: string }) => void sent.push(o),
      },
      notes: {
        getPending: async () => ({ notifications: [] }),
        schedule: ok,
        createChannel: ok,
        checkPermissions: async () => ({ display: 'granted' }),
        addListener: async () => ({ remove: ok }),
      } as unknown as Notes,
      go: () => {},
      toast: () => {},
      unseenSnippets: () => 0,
      rand3: () => 'abc',
      askGeo: ok,
    } as unknown as NativeDeps);
    stop = api.start();
    return api;
  }
  const change = async (s: Settings) => {
    store.settings = s;
    store.saveSettings();
    await vi.advanceTimersByTimeAsync(SCHED_DEBOUNCE_MS + 500);
  };

  it('a synced change of only the style or the days reaches the phone', async () => {
    store.settings = { ...custom(rem('a', '18:00')), alertsMigrated: true };
    run();
    await vi.advanceTimersByTimeAsync(9000);
    let n = sent.length;
    await change({ ...custom(rem('a', '18:00', [], { alert: 'normal' })), alertsMigrated: true });
    expect(sent.length).toBe(n + 1);
    expect(JSON.parse(sent[n].json)[0].call).toBe(false);
    n = sent.length;
    await change({ ...custom(rem('a', '18:00', [4, 5], { alert: 'normal' })), alertsMigrated: true });
    expect(JSON.parse(sent[n].json)[0].rep).toBe((1 << 4) | (1 << 5));
  });
  it('a to-do done elsewhere after its alert rang: the phone hears that it is gone', async () => {
    const t = { id: 'x', text: 'bank', due: '2026-12-10', time: '09:30', done: false };
    // evening: no to-do nudge is left that would change the list by itself
    vi.setSystemTime(new Date(2026, 11, 10, 21, 0));
    store.settings = { ...S({ todos: [t] }), alertsMigrated: true };
    run();
    await vi.advanceTimersByTimeAsync(9000);
    const n = sent.length;
    expect(JSON.parse(sent[n - 1].live || '[]')).toHaveLength(1);
    await change({ ...S({ todos: [{ ...t, done: true }] }), alertsMigrated: true });
    expect(sent.length).toBe(n + 1);
    expect(sent[n].live).toBe('[]');
  });
  it('alerts turned off: snoozed ones go too', async () => {
    store.settings = { ...custom(rem('a', '18:00')), alertsMigrated: true };
    const api = run();
    await vi.advanceTimersByTimeAsync(9000);
    localStorage.removeItem('daily_log_push_v1');
    await api.disableAlerts();
    expect(sent[sent.length - 1]).toEqual({ json: '[]', off: true });
  });
  it('a rejected sip is not water: nothing is added and the plan still covers the rest of the goal', async () => {
    store.settings = { profile: { wake: '07:00', bed: '23:00' }, alertsMigrated: true } as Settings;
    const before = currentSchedule(new Date(), true).filter((x) => x.wp2);
    // the phone rejected the first sip: takePending has nothing, the app opens 1 minute after it rang
    vi.setSystemTime(before[0].at + 60000);
    run('[]');
    await vi.advanceTimersByTimeAsync(9000);
    expect(getWaterTotal(store.data['2026-12-10'] || [])).toBe(0);
    const list = JSON.parse(sent[sent.length - 1].json) as { at: number; id: number; ml: number }[];
    expect(list.length).toBeGreaterThan(0);
    expect(list.some((x) => x.id === Math.floor(before[0].at / 60000) % 2000000000)).toBe(false);
    // the water of the sip you did not drink is spread over the later ones
    const day = (l: { at: number; ml?: unknown }[]) =>
      l.filter((x) => x.at > before[0].at && x.at < ms(11, 4)).reduce((n, x) => n + Number(x.ml), 0);
    expect(day(list)).toBeGreaterThanOrEqual(day(before));
  });
});
