// Reminder reliability (ask E, Part A): the 4 AM day rule, stable sources for every reminder (a change or a delete
// drops its snooze on the phone), level 6 sending every alert to the phone, the health check and its cards.
import { afterEach, describe, expect, it } from 'vitest';
import { alertId, remindersJson, splitReminders, type SchedItem } from '../../src/lib/nativeBridge/wp2';
import {
  alertsFromHere,
  batteryOk,
  DUP_TITLE,
  healthItems,
  healthNow,
  healthProblems,
  healthSet,
  otherApps,
  SAMSUNG_STEPS,
  showDupCard,
  warnText,
  WARN_TITLE,
  type HealthCtx,
  type HealthStatus,
} from '../../src/lib/reminders/health';
import {
  appAt,
  appDayKey,
  appDow,
  customSrc,
  dailySrc,
  daysMask,
  liveSources,
  todoSrc,
  ver,
} from '../../src/lib/reminders/schedule';
import type { Settings } from '../../src/lib/storage/types';

const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();

describe('4 AM day rule', () => {
  it('a time before 4 AM belongs to the day before', () => {
    // Tue 15 Dec 2026 01:00 is still Monday's app day
    expect(appDow(at(2026, 12, 15, 1))).toBe(1);
    expect(appDow(at(2026, 12, 15, 4))).toBe(2);
    expect(appDayKey(at(2026, 12, 15, 3, 59))).toBe('2026-12-14');
    expect(appDayKey(at(2026, 12, 15, 4))).toBe('2026-12-15');
  });
  it('appAt puts minutes before 4 AM on the next calendar date', () => {
    expect(appAt('2026-12-14', 60)).toBe(at(2026, 12, 15, 1));
    expect(appAt('2026-12-14', 9 * 60)).toBe(at(2026, 12, 14, 9));
    expect(appAt('2026-12-14', 240)).toBe(at(2026, 12, 14, 4));
  });
  it('days mask: bit 0 is Sunday, none chosen is every day', () => {
    expect(daysMask(undefined)).toBe(127);
    expect(daysMask([])).toBe(127);
    expect(daysMask([0, 6])).toBe(65);
    expect(daysMask([9])).toBe(127);
  });
});

describe('reminder sources', () => {
  const rem = { id: 'a1', time: '09:00', label: 'Vitamin D', days: [1, 3] } as never;
  it('the same reminder gives the same source, any change a new one', () => {
    const s1 = customSrc(rem);
    expect(s1).toMatch(/^ca1:/);
    expect(customSrc({ ...(rem as object), id: 'a1' } as never)).toBe(s1);
    expect(customSrc({ ...(rem as object), time: '09:05' } as never)).not.toBe(s1);
    expect(customSrc({ ...(rem as object), label: 'Vitamin C' } as never)).not.toBe(s1);
    expect(customSrc({ ...(rem as object), days: [1] } as never)).not.toBe(s1);
  });
  it('ver is short and stable', () => {
    expect(ver(['x', 1])).toBe(ver(['x', 1]));
    expect(ver(['x', 1])).not.toBe(ver(['x', 2]));
    expect(ver(['x', 1])).toMatch(/^[0-9a-z]+$/);
  });
  it('live list: on reminders, open timed to-dos and daily to-dos; deleted or done ones are not in it', () => {
    const s = {
      reminders: {
        custom: [rem, { id: 'off', time: '10:00', label: 'Off', on: false }],
      },
      todos: [
        { id: 't1', text: 'Call bank', due: '2026-12-14', time: '11:00' },
        { id: 't2', text: 'Done one', due: '2026-12-14', time: '12:00', done: true },
        { id: 't3', text: 'No time', due: '2026-12-14' },
      ],
      todoDaily: [{ id: 'd1', text: 'Stretch', time: '07:30' }],
    } as unknown as Settings;
    const live = liveSources(s);
    expect(live).toEqual([
      customSrc(rem),
      todoSrc({ id: 't1', text: 'Call bank', due: '2026-12-14', time: '11:00' }),
      dailySrc({ id: 'd1', text: 'Stretch', time: '07:30' }),
    ]);
    expect(live.some((x) => x.startsWith('coff:'))).toBe(false);
    expect(live.some((x) => x.startsWith('tt2:'))).toBe(false);
  });
});

describe('level 6: every alert goes to the phone', () => {
  const t0 = at(2026, 12, 14, 9);
  const al = (kind: string, call = false) => ({ kind, call, secs: 30, ml: 0, mark: 0, go: 'reminders' });
  const items: SchedItem[] = [
    { at: t0, title: 'Vitamin D', body: '', tag: 'c-a1', al: al('reminder'), src: 'ca1:abc', rep: 2, hm: 540 },
    {
      at: t0 + 60000,
      title: 'Lunch pill',
      body: '',
      tag: 'c-m1',
      al: al('reminder'),
      src: 'cm1:x',
      once: 'cm1@2026-12-14',
    },
    { at: t0 + 120000, title: 'Call bank', body: '', tag: 'todo-t1', al: al('todo', true), src: 'tt1:y' },
    { at: t0 + 180000, title: 'No kind', body: '' },
  ];
  it('level 5 sends only call-like alerts; level 6 sends every tagged one', () => {
    expect(JSON.parse(remindersJson(items)).map((x: { title: string }) => x.title)).toEqual(['Call bank']);
    expect(JSON.parse(remindersJson(items, true)).map((x: { title: string }) => x.title)).toEqual([
      'Vitamin D',
      'Lunch pill',
      'Call bank',
    ]);
  });
  it('level 6 carries src, once and the daily repeat; level 5 does not', () => {
    const [a, b, c] = JSON.parse(remindersJson(items, true));
    expect(a).toMatchObject({ src: 'ca1:abc', rep: 2, hm: 540, id: alertId(t0, 'c-a1') });
    expect(b).toMatchObject({ src: 'cm1:x', once: 'cm1@2026-12-14' });
    expect(b.rep).toBeUndefined();
    expect(c.src).toBe('tt1:y');
    const old = JSON.parse(remindersJson(items))[0];
    expect(old.src).toBeUndefined();
  });
  it('a bad repeat minute is left out', () => {
    const [a] = JSON.parse(remindersJson([{ ...items[0], hm: 1440 }], true));
    expect(a.rep).toBeUndefined();
    expect(a.hm).toBeUndefined();
  });
  it('split: on level 6 only untagged items stay with the notification plugin', () => {
    const r = splitReminders(items, true, true);
    expect(r.rest.map((x) => x && x.title)).toEqual(['No kind']);
    expect(JSON.parse(r.toPhone || '[]')).toHaveLength(3);
    const r5 = splitReminders(items, true);
    expect(r5.rest).toHaveLength(3);
  });
  it('stable ids: the same reminder at the same minute always gets the same id', () => {
    expect(alertId(t0, 'c-a1')).toBe(alertId(t0 + 30000, 'c-a1'));
    expect(alertId(t0, 'c-a1')).not.toBe(alertId(t0 + 60000, 'c-a1'));
  });
});

describe('health check', () => {
  const good: HealthStatus = {
    notes: true,
    exact: true,
    battery: true,
    mic: true,
    fullScreen: true,
    restricted: false,
    bucket: 10,
    maker: 'samsung',
    channels: [
      { id: 'reminders', name: 'Reminders', on: true },
      { id: 'water', name: 'Water', on: true },
    ],
    others: [],
    planned: 5,
    snoozed: 1,
    nextAt: at(2026, 12, 14, 9, 30),
  };
  const ctx: HealthCtx = { anyCall: true, from: null, alertsOn: true };
  afterEach(() => healthSet(null));

  it('nothing before the phone answers', () => {
    expect(healthItems(null, ctx)).toEqual([]);
    expect(healthProblems(null, ctx)).toEqual([]);
    expect(showDupCard(null, ctx)).toBe(false);
  });
  it('all green: no problems, alarm count and next time shown', () => {
    const items = healthItems(good, ctx);
    expect(items.every((x) => x.ok)).toBe(true);
    expect(items.map((x) => x.key)).toEqual([
      'notes',
      'exact',
      'full',
      'battery',
      'ch-reminders',
      'ch-water',
      'alarms',
    ]);
    expect(items.find((x) => x.key === 'alarms')!.sub).toBe('6 alerts, next at 9:30 am');
    expect(healthProblems(good, ctx)).toEqual([]);
  });
  it('Samsung sleeping apps: restricted or the restricted bucket is red, with Samsung steps', () => {
    for (const st of [
      { ...good, restricted: true },
      { ...good, bucket: 45 },
      { ...good, battery: false },
    ]) {
      expect(batteryOk(st)).toBe(false);
      const b = healthItems(st, ctx).find((x) => x.key === 'battery')!;
      expect(b.ok).toBe(false);
      expect(b.fix).toBe('battery');
      expect(b.sub).toContain(SAMSUNG_STEPS);
    }
    const other = healthItems({ ...good, maker: 'google', restricted: true }, ctx).find((x) => x.key === 'battery')!;
    expect(other.sub).not.toContain('Samsung');
  });
  it('a notification category turned off is red with its own fix', () => {
    const st = { ...good, channels: [{ id: 'reminders', name: 'Reminders', on: false }] };
    const p = healthProblems(st, ctx);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ key: 'ch-reminders', fix: 'channel', channel: 'reminders' });
    expect(warnText(p)).toBe('Reminders: Turned off in phone settings: these alerts never show.');
  });
  it('full screen only matters when a call-like alert is used', () => {
    const st = { ...good, fullScreen: false };
    expect(healthProblems(st, ctx).map((x) => x.key)).toEqual(['full']);
    expect(healthProblems(st, { ...ctx, anyCall: false })).toEqual([]);
  });
  it('no alarms set while alerts are on is red; alerts off is fine', () => {
    const st = { ...good, planned: 0, snoozed: 0 };
    expect(healthProblems(st, ctx).map((x) => x.key)).toEqual(['alarms']);
    expect(healthProblems(st, { ...ctx, alertsOn: false })).toEqual([]);
  });
  it('several problems: one line naming them', () => {
    const st = { ...good, notes: false, exact: false };
    expect(warnText(healthProblems(st, ctx))).toBe(
      '2 things on this phone can stop reminders: Notifications, Alarms and reminders. Tap Fix.',
    );
    expect(WARN_TITLE).toBe('Some reminders may not ring');
  });
  it('another of my apps installed: the dup card until a choice is made', () => {
    const st = { ...good, others: ['com.atharva.dailylog', 'com.daily.parn'] };
    expect(otherApps(st)).toEqual(['Daily Log', 'Parn']);
    expect(showDupCard(st, ctx)).toBe(true);
    expect(DUP_TITLE).toBe('Alerts are on in more than one app');
    const apps = healthItems(st, ctx).find((x) => x.key === 'apps')!;
    expect(apps.ok).toBe(false);
    expect(showDupCard(st, { ...ctx, from: 'here' })).toBe(false);
    expect(healthItems(st, { ...ctx, from: 'here' }).find((x) => x.key === 'apps')!.ok).toBe(true);
    // the apps line is never on the warning card (the dup card asks instead)
    expect(healthProblems(st, ctx)).toEqual([]);
  });
  it('"Keep this one silent": no alerts from this app, no warnings', () => {
    expect(alertsFromHere(null)).toBe(true);
    expect(alertsFromHere('here')).toBe(true);
    expect(alertsFromHere('other')).toBe(false);
    const st = { ...good, notes: false };
    expect(healthProblems(st, { ...ctx, from: 'other' })).toEqual([]);
    expect(
      healthItems({ ...good, planned: 0, snoozed: 0 }, { ...ctx, from: 'other' }).find((x) => x.key === 'alarms')!.ok,
    ).toBe(true);
  });
  it('the shared answer', () => {
    healthSet(good);
    expect(healthNow()).toBe(good);
  });
});
