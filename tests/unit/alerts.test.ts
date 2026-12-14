import { describe, expect, it } from 'vitest';
import {
  alertsSummary,
  anyCall,
  askFullScreenNow,
  callSecs,
  itemKind,
  itemStyle,
  kindStyle,
  migrateAlerts,
  quietKinds,
  quietLine,
  quietOn,
  quietStart,
  quietStop,
  quietToggle,
  quietUntil,
  reminderStyle,
  tagAlerts,
} from '../../src/lib/reminders/alerts';
import { alertId, parseVisits, remindersJson, splitReminders, wp2ReminderId } from '../../src/lib/nativeBridge/wp2';
import type { ScheduleItem } from '../../src/lib/reminders/schedule';
import type { Settings } from '../../src/lib/storage/types';

const T = new Date(2026, 11, 13, 10, 0).getTime();
const rem = (id: string, alert?: 'call' | 'normal') => ({
  id,
  label: 'Pill',
  time: '10:30' as const,
  days: [],
  on: true,
  ...(alert ? { alert } : {}),
});

describe('alert styles (Settings > Alerts)', () => {
  it('every kind is Call-like until you pick Normal', () => {
    const s: Settings = {};
    expect(kindStyle(s, 'water')).toBe('call');
    expect(kindStyle(s, 'todo')).toBe('call');
    expect(kindStyle({ alerts: { water: 'normal' } }, 'water')).toBe('normal');
    expect(kindStyle({ alerts: { water: 'normal' } }, 'bottle')).toBe('call');
  });
  it('a reminder follows Reminders unless it has its own choice', () => {
    const s: Settings = { alerts: { reminder: 'normal' } };
    expect(reminderStyle(s, {})).toBe('normal');
    expect(reminderStyle(s, { alert: 'call' })).toBe('call');
    expect(reminderStyle({}, { alert: 'normal' })).toBe('normal');
  });
  it('length: 30 s, 1 min, 2 min or until tapped; 2 min by default', () => {
    expect(callSecs({})).toBe(120);
    expect(callSecs({ callSecs: 30 })).toBe(30);
    expect(callSecs({ callSecs: 0 })).toBe(0);
    expect(callSecs({ callSecs: 45 })).toBe(120);
  });
  it('summary line', () => {
    expect(alertsSummary({})).toBe('Call-like for all, 2 min');
    expect(alertsSummary({ alerts: { water: 'normal' }, callSecs: 60 })).toBe('Call-like for 3 of 4, 1 min');
    expect(alertsSummary({ alerts: { water: 'normal', bottle: 'normal', reminder: 'normal', todo: 'normal' } })).toBe(
      'Normal for all',
    );
  });
});

describe('once after the update: your reminders become Call-like', () => {
  it('switches each one and keeps everything else', () => {
    const s: Settings = {
      reminders: {
        water: { on: true, mode: 'smart' },
        custom: [rem('a', 'normal'), { ...rem('b'), meal: { meal: 'lunch', rel: 'after', gap: 15 }, days: [1, 3] }],
      },
      name: 'X',
    };
    const m = migrateAlerts(s)!;
    expect(m.alertsMigrated).toBe(true);
    expect(m.name).toBe('X');
    expect(m.reminders!.water).toEqual({ on: true, mode: 'smart' });
    expect(m.reminders!.custom!.map((x) => x.alert)).toEqual(['call', 'call']);
    expect(m.reminders!.custom![1].meal).toEqual({ meal: 'lunch', rel: 'after', gap: 15 });
    expect(m.reminders!.custom![1].days).toEqual([1, 3]);
    expect(m.reminders!.custom![1].label).toBe('Pill');
  });
  it('runs only once, so a later Normal pick stays', () => {
    const once = migrateAlerts({ reminders: { custom: [rem('a')] } })!;
    const later: Settings = { ...once, reminders: { custom: [rem('a', 'normal')] } };
    expect(migrateAlerts(later)).toBeNull();
  });
  it('no reminders yet: only the flag', () => {
    expect(migrateAlerts({})).toEqual({ alertsMigrated: true });
  });
});

describe('which alerts the phone shows by itself (app level 5)', () => {
  const water: ScheduleItem & { wp2: number; w2: { end: number; ml: number } } = {
    at: T + 30 * 60000,
    title: 'Water: 200 ml',
    body: 'b',
    tag: 'water',
    wp2: 1,
    w2: { end: T + 90 * 60000, ml: 200 },
  };
  const step: ScheduleItem = {
    at: T + 40 * 60000,
    title: 'Your water bottle',
    body: 'Drink to mark 3 (250 ml)',
    tag: 'bp2',
    bstep: { ml: 250, mark: 3 },
  };
  const pill: ScheduleItem = {
    at: T + 50 * 60000,
    title: 'Pill',
    body: 'Your reminder for 10:50',
    tag: 'cabc',
    channel: 'r',
  };
  const todo: ScheduleItem = { at: T + 60 * 60000, title: 'To-do', body: 'Call mum', tag: 'tx1' };
  const nudge: ScheduleItem = { at: T + 70 * 60000, title: 'Your water bottle', body: 'Finished it?', tag: 'bottle' };

  it('kinds from tags', () => {
    expect(itemKind(water)).toBe('water');
    expect(itemKind(step)).toBe('bottle');
    expect(itemKind(pill)).toBe('reminder');
    expect(itemKind(todo)).toBe('todo');
    expect(itemKind({ tag: 'todo-am' })).toBe('todo');
    expect(itemKind({ tag: 'td9' })).toBe('todo');
    expect(itemKind(nudge)).toBe('note');
  });
  it("a reminder's own Normal wins over the Reminders choice", () => {
    const s: Settings = { reminders: { custom: [rem('abc', 'normal')] } };
    expect(itemStyle(s, pill)).toBe('normal');
    expect(itemStyle({}, pill)).toBe('call');
    expect(itemStyle({ alerts: { bottle: 'normal' } }, nudge)).toBe('normal');
  });
  it('call-like ones and bottle steps go to the phone; Normal reminders stay with the old notifications', () => {
    const s: Settings = { alerts: { todo: 'normal', bottle: 'normal' }, callSecs: 60 };
    const list = tagAlerts([water, step, pill, todo, nudge], s);
    const r = splitReminders(list, true);
    expect(r.rest.map((x) => x && x.tag)).toEqual(['tx1', 'bottle']);
    const sent = JSON.parse(r.toPhone!);
    expect(sent.map((x: { kind: string }) => x.kind)).toEqual(['water', 'bottle', 'reminder']);
    expect(sent[0]).toMatchObject({ id: wp2ReminderId(water.at), ml: 200, call: true, secs: 60, go: 'water' });
    expect(sent[1]).toMatchObject({
      ml: 250,
      mark: 3,
      call: false,
      end: step.at + 30 * 60000,
      body: 'Drink to mark 3 (250 ml)',
    });
    expect(sent[2]).toMatchObject({ ml: 0, call: true, go: 'reminders', end: pill.at + 3 * 3600000 });
  });
  it('without the level 5 tags nothing changes (level 4 app)', () => {
    const r = splitReminders([water, step, pill], true);
    expect(r.rest.map((x) => x && x.tag)).toEqual(['bp2', 'cabc']);
    expect(JSON.parse(remindersJson([water]))[0].kind).toBeUndefined();
  });
  it('ids never meet: plan ids are minutes, others minutes x 7 + 1..6', () => {
    const a = alertId(step.at, 'bp2');
    const b = alertId(step.at, 'cabc');
    expect(a).not.toBe(wp2ReminderId(step.at));
    expect(a % 7).toBeGreaterThan(0);
    expect(Math.floor(a / 7)).toBe(Math.floor(step.at / 60000) % 2000000000);
    expect([a, b].every((x) => x > 6 * wp2ReminderId(T + 86400000))).toBe(true);
  });
});

describe('the Urine widget and the full screen question', () => {
  it('visits from the widget are read safely', () => {
    expect(parseVisits({ list: '[[1000,3],[2000,0],[0,1],[3000,7],"x"]' })).toEqual([
      [1000, 3],
      [2000, 0],
    ]);
    expect(parseVisits({ list: 'nope' })).toEqual([]);
    expect(parseVisits(null)).toEqual([]);
  });
  it('asks once, only in the app, level 5, call-like in use and not allowed', () => {
    const base = { native: true, level: 5, anyCall: true, allowed: false, asked: false };
    expect(askFullScreenNow(base)).toBe(true);
    expect(askFullScreenNow({ ...base, asked: true })).toBe(false);
    expect(askFullScreenNow({ ...base, allowed: true })).toBe(false);
    expect(askFullScreenNow({ ...base, allowed: undefined })).toBe(false);
    expect(askFullScreenNow({ ...base, level: 4 })).toBe(false);
    expect(askFullScreenNow({ ...base, native: false })).toBe(false);
    expect(askFullScreenNow({ ...base, anyCall: false })).toBe(false);
  });
  it('anyCall: false only when every kind and every reminder is Normal', () => {
    const all = { water: 'normal', bottle: 'normal', reminder: 'normal', todo: 'normal' } as const;
    expect(anyCall({ alerts: all })).toBe(false);
    expect(anyCall({ alerts: all, reminders: { custom: [rem('a', 'call')] } })).toBe(true);
    expect(anyCall({})).toBe(true);
  });
});

describe('Quiet for today', () => {
  const at = (h: number, m = 0, day = 13) => new Date(2026, 11, day, h, m).getTime();
  const now = new Date(2026, 11, 13, 22, 0);
  const sip: ScheduleItem & { wp2: number; w2: { end: number; ml: number } } = {
    at: at(22, 30),
    title: 'Water: 200 ml',
    body: 'b',
    tag: 'water',
    wp2: 1,
    w2: { end: at(23, 30), ml: 200 },
  };
  const pill: ScheduleItem = { at: at(23, 0), title: 'Pill', body: 'b', tag: 'cabc' };
  const step: ScheduleItem = { at: at(23, 10), title: 'Bottle', body: 'b', tag: 'bp1', bstep: { ml: 250, mark: 2 } };
  const todo: ScheduleItem = { at: at(23, 20), title: 'To-do', body: 'b', tag: 'tx1' };
  const nudge: ScheduleItem = { at: at(23, 25), title: 'Bottle', body: 'Finished it?', tag: 'bottle' };
  const late: ScheduleItem = { at: at(4, 30, 14), title: 'Pill', body: 'b', tag: 'cabc' };

  it('ends at the next 4:00 AM, also when turned on after midnight', () => {
    expect(quietUntil(now)).toBe(at(4, 0, 14));
    expect(quietUntil(new Date(2026, 11, 14, 1, 0))).toBe(at(4, 0, 14));
    expect(quietUntil(new Date(2026, 11, 14, 4, 0))).toBe(at(4, 0, 15));
  });
  it('on for the day it was turned on only; turns itself off at 4 AM', () => {
    const s = quietStart({}, now);
    expect(s.quietToday).toEqual({ day: '2026-12-13', kinds: 'all' });
    expect(quietOn(s, now)).toBe(true);
    expect(quietOn(s, new Date(2026, 11, 14, 3, 59))).toBe(true);
    expect(quietOn(s, new Date(2026, 11, 14, 4, 0))).toBe(false);
    expect(quietLine(s, now)).toBe('Quiet until 4:00 AM');
    expect(alertsSummary(s, now)).toBe('Quiet until 4:00 AM');
    expect(alertsSummary(s, new Date(2026, 11, 14, 4, 1))).toBe('Call-like for all, 2 min');
    expect(quietStop(s).quietToday).toBeUndefined();
    expect(quietKinds(s, now)).toEqual(['water', 'bottle', 'reminder', 'todo']);
  });
  it('kind chips: All, or the ones you pick; none left goes back to All', () => {
    expect(quietToggle('all', 'water')).toEqual(['water']);
    expect(quietToggle(['water'], 'todo')).toEqual(['water', 'todo']);
    expect(quietToggle(['water', 'todo'], 'water')).toEqual(['todo']);
    expect(quietToggle(['todo'], 'todo')).toBe('all');
    expect(quietToggle(['water', 'bottle', 'reminder'], 'todo')).toBe('all');
    expect(quietToggle(['water'], 'all')).toBe('all');
  });
  it('covered kinds go to the phone as silent until 4 AM and keep their own style for later', () => {
    const s: Settings = { ...quietStart({}, now, ['water', 'bottle', 'todo']), alerts: { todo: 'normal' } };
    const list = tagAlerts([sip, pill, step, todo, nudge, late], s, now);
    const end = at(4, 0, 14);
    expect(list.map((x) => x.al.quietEnd)).toEqual([end, undefined, end, end, end, undefined]);
    expect(list.map((x) => x.al.call)).toEqual([true, true, true, false, true, true]);
    const r = splitReminders(list, true);
    // the quiet Normal to-do and the quiet bottle nudge go to the phone too, so they stay silent
    expect(r.rest).toEqual([]);
    const sent = JSON.parse(r.toPhone!) as { kind: string; quietEnd?: number; call: boolean }[];
    expect(sent.map((x) => [x.kind, x.quietEnd || 0])).toEqual([
      ['water', end],
      ['reminder', 0],
      ['bottle', end],
      ['todo', end],
      ['note', end],
      ['reminder', 0],
    ]);
  });
  it('off, or the next day: nothing is quiet', () => {
    expect(tagAlerts([sip, pill], {}, now).every((x) => !x.al.quietEnd)).toBe(true);
    const old = quietStart({}, new Date(2026, 11, 12, 22, 0));
    expect(tagAlerts([sip, pill], old, now).every((x) => !x.al.quietEnd)).toBe(true);
  });
});
