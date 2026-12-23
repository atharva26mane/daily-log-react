// Reminders and alerts (FEATURES 9): schedule, smart gap, own reminders, `__remAdd` (incl. the FEATURES 40 substring
// bug), nudge card. There is no old test file just for reminders; these are new cases written from the old code.
// Deferred to Phase 4: the settings sheet, the native/push hand-off (`pushSchedule`), notification permission.
import { describe, expect, it } from 'vitest';
import type { AllData, CustomReminder, Settings } from '../../src/lib/storage/types';
import {
  addReminder,
  buildSchedule,
  daysText,
  deleteReminder,
  goFor,
  modeGap,
  nextFire,
  nudge,
  pickedDays,
  remAdd,
  rowSub,
  saveReminder,
  schedContext,
  scheduleSig,
  setReminderOn,
  smartNote,
  sortedReminders,
  waterGap,
  waterGuards,
  wpRowText,
  type NudgeInput,
  type SchedCtx,
} from '../../src/lib/reminders';

const NOW = new Date(2026, 11, 11, 10, 0); // Fri
const rem = (id: string, label: string, time: string, days: number[] = [], on = true): CustomReminder => ({
  id,
  label,
  time,
  days,
  on,
});
const S = (o: Partial<Settings> = {}): Settings =>
  ({
    profile: { wake: '06:30', bed: '23:00', goals: [] },
    mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
    ...o,
  }) as unknown as Settings;
const ctx = (o: Partial<SchedCtx> = {}): SchedCtx => ({
  now: 600,
  wake: 390,
  bed: 1380,
  target: 2500,
  total: 0,
  activity: 'moderate',
  goals: [],
  texts: [],
  lastWater: null,
  ...o,
});

describe('smart gap', () => {
  it('starts at 120 and moves with the day', () => {
    expect(waterGap({ now: 600, wake: 390, bed: 1380, target: 2500, total: 550 })).toMatchObject({
      gap: 120,
      reasons: [],
    });
    expect(waterGap({ now: 900, wake: 390, bed: 1380, target: 2500, total: 0, activity: 'active' }).gap).toBe(75);
    expect(waterGap({ now: 600, wake: 390, bed: 1380, target: 2500, total: 2000 }).reasons).toEqual([
      'you are ahead of pace',
    ]);
  });
  it('urine and constipation from the words; clamped 60-180', () => {
    const g = waterGap({
      now: 900,
      wake: 390,
      bed: 1380,
      target: 2500,
      total: 0,
      activity: 'active',
      texts: ['dark yellow urine', 'constipated'],
    });
    expect(g.gap).toBe(60);
    expect(g.urine).toBe('dark');
    expect(g.consti).toBe(true);
    expect(waterGap({ now: 600, wake: 390, bed: 1380, target: 2500, total: 2000, texts: ['pale urine'] }).gap).toBe(
      180,
    );
    expect(
      waterGap({ now: 600, wake: 390, bed: 1380, target: 2500, total: 600, texts: ['dark urine', 'pale urine'] }).urine,
    ).toBe('pale');
  });
  it('fixed modes and the note', () => {
    expect(modeGap(ctx(), '60')).toEqual({ gap: 60, reasons: [] });
    expect(modeGap(ctx(), 'junk').gap).toBe(waterGap(ctx()).gap);
    expect(smartNote('120', { gap: 120, reasons: [] })).toBe(
      'A reminder every 2 hour(s) while you are behind your goal, between your wake and bed time.',
    );
    expect(smartNote(undefined, { gap: 95, reasons: ['you are behind for this time of day'] })).toMatch(
      /^Smart gap right now: about 95 minutes \(you are behind/,
    );
  });
});

describe('schedule', () => {
  it('context from the log', () => {
    const data: AllData = {
      '2026-12-11': [
        { id: 'a', text: 'water 300ml', cat: 'water', time: '09:15', createdAt: 1 },
        { id: 'b', text: 'water', cat: 'water', time: '09:40', createdAt: 2 },
      ],
      '2026-12-10': [{ id: 'c', text: 'dark urine', cat: 'symptoms', time: '20:00', createdAt: 3 }],
    };
    const c = schedContext(S(), data, NOW, 2500);
    expect(c).toMatchObject({ now: 600, wake: 390, bed: 1380, total: 300, lastWater: 555 });
    expect(c.texts).toEqual(['dark urine', 'water 300ml', 'water']);
  });
  it('custom reminders today and tomorrow, by weekday; to-dos; nudges', () => {
    const settings = S({
      reminders: {
        water: { on: false, mode: 'smart' },
        custom: [rem('1', 'Pills', '21:00'), rem('2', 'Gym', '07:00', [6]), rem('3', 'Off', '12:00', [], false)],
      },
      todos: [
        { id: 'x', text: 'call bank', when: 'today', due: '2026-12-11', time: '11:00', done: false, created: 1 },
        { id: 'y', text: 'pick up', when: 'tomorrow', due: '2026-12-12', time: '', done: false, created: 1 },
      ],
      todoDaily: [{ id: 'd1', text: 'read', time: '08:00' }],
    } as unknown as Partial<Settings>);
    const out = buildSchedule({ now: NOW, settings, ctx: ctx() });
    const at = (d: number, h: number, m = 0) => new Date(2026, 11, 11 + d, h, m).getTime();
    expect(out.map((x) => [x.at, x.tag])).toEqual([
      [at(0, 11), 'tx'],
      [at(0, 18, 30), 'todo-pm'],
      [at(0, 21), 'c1'],
      [at(1, 7), 'c2'],
      [at(1, 7, 15), 'todo-am'],
      [at(1, 8), 'tdd1'],
    ]); // tomorrow 21:00 is past the 30 h horizon
    expect(out.find((x) => x.tag === 'todo-pm')?.body).toBe('1 task is still open.');
    expect(out.find((x) => x.tag === 'todo-am')?.body).toBe('1 task is planned for today.');
    expect(out.find((x) => x.tag === 'c1')?.body).toBe('Your reminder for 21:00');
  });
  it('smart water alerts: skip meals, 7 at most, then Good morning', () => {
    const settings = S({ reminders: { water: { on: true, mode: '120' } } } as unknown as Partial<Settings>);
    const out = buildSchedule({ now: NOW, settings, ctx: ctx({ lastWater: 540 }) });
    const water = out.filter((x) => x.tag === 'water');
    expect(water[0].title).toBe('Time for water');
    expect(water[0].body).toBe('About 300 ml now.');
    const mins = water.map((x) => new Date(x.at).getHours() * 60 + new Date(x.at).getMinutes());
    // last water 09:00, every 120 min: 11:00, 13:00 (not inside the 35 min before lunch), 15:00 ... until bed
    expect(mins).toEqual([660, 780, 900, 1020, 1140, 1260, 420]);
    const smart = buildSchedule({ now: NOW, settings: S(), ctx: ctx({ lastWater: 540 }) }).filter(
      (x) => x.tag === 'water',
    );
    expect(smart[0].body).toBe('About 300 ml now. You are behind for this time of day.');
    expect(water[water.length - 1].title).toBe('Good morning');
    expect(water.length).toBeLessThanOrEqual(8);
  });
  it('no water yet: first alert says so; a meal soon moves it after the meal', () => {
    const out = buildSchedule({ now: new Date(2026, 11, 11, 12, 30), settings: S(), ctx: ctx({ now: 750 }) });
    expect(out[0].title).toBe('No water yet today');
    expect(new Date(out[0].at).getHours() * 60 + new Date(out[0].at).getMinutes()).toBe(810);
  });
  it('goal met or water off: no water alerts; a water plan replaces them (max 200)', () => {
    expect(
      buildSchedule({ now: NOW, settings: S(), ctx: ctx({ total: 2500 }) }).filter((x) => x.tag === 'water'),
    ).toEqual([]);
    const plan = (h: number) =>
      Array.from({ length: 30 }, (_, k) => ({
        at: NOW.getTime() + (k + 1) * 15 * 60000, // 15 min apart: the water guard keeps one per 15 min
        title: 'Sip',
        body: 'x',
        tag: 'wp',
      })).filter((x) => x.at <= h);
    expect(buildSchedule({ now: NOW, settings: S(), ctx: ctx(), wp2On: true, planReminders: plan })).toHaveLength(30);
  });
  it('an open bottle: one nudge at 3 h, bottle alerts, no plan sips', () => {
    const settings = S({ bottleOpen: { start: NOW.getTime() - 3600000, size: 1000 } } as unknown as Partial<Settings>);
    const out = buildSchedule({
      now: NOW,
      settings,
      ctx: ctx(),
      wpOn: true,
      planReminders: () => [{ at: NOW.getTime() + 5, title: 'p', body: '', tag: 'wp' }],
      bottleAlerts: () => [{ at: NOW.getTime() + 9, title: 'b', body: '', tag: 'bp1' }],
    });
    expect(out.map((x) => x.tag)).toEqual(['bp1', 'bottle']);
    expect(out[1].at).toBe(NOW.getTime() + 2 * 3600000);
  });
  it('without a plan, at most 14', () => {
    const custom = Array.from({ length: 20 }, (_, k) => rem(String(k), 'r' + k, '23:' + String(k).padStart(2, '0')));
    expect(
      buildSchedule({
        now: NOW,
        settings: S({ reminders: { custom } } as unknown as Partial<Settings>),
        ctx: ctx({ total: 3000 }),
      }),
    ).toHaveLength(14);
  });
  it('OLD-BUG: goFor only opens screens for tags with digits right after t / c', () => {
    expect(goFor('water')).toBe('water');
    expect(goFor('bottle')).toBe('water');
    expect(goFor('todo-am')).toBe('todo');
    expect(goFor('t123')).toBe('todo');
    expect(goFor('c9')).toBe('reminders');
    expect(goFor('tmj3kabc')).toBe('');
    expect(goFor('cmj3k')).toBe('');
  });
  it('signature', () => {
    expect(scheduleSig([{ at: 1, title: 'a', body: 'b', tag: 'x' }])).toBe('[[1,"a","b"]]');
  });
});

describe('own reminders', () => {
  it('next fire', () => {
    expect(nextFire({ time: '10:25', days: [] }, NOW)).toBe('in 25 min');
    expect(nextFire({ time: '12:05', days: [] }, NOW)).toBe('in 2h 5m');
    expect(nextFire({ time: '13:00', days: [] }, NOW)).toBe('in 3h');
    expect(nextFire({ time: '23:00', days: [] }, NOW)).toBe('today');
    expect(nextFire({ time: '09:00', days: [] }, NOW)).toBe('tomorrow');
    expect(nextFire({ time: '09:00', days: [1] }, NOW)).toBe('Mon');
    expect(nextFire({ time: '09:00', days: [9] }, NOW)).toBe('');
  });
  it('days text and row line', () => {
    expect(daysText({ days: [] })).toBe('Every day');
    expect(daysText({ days: [1, 2, 3, 4, 5] })).toBe('Weekdays');
    expect(daysText({ days: [6, 0] })).toBe('Weekends');
    expect(daysText({ days: [1, 3] })).toBe('Mon, Wed');
    expect(rowSub(rem('1', 'a', '10:25'), NOW)).toBe('Every day · next in 25 min');
    expect(rowSub(rem('1', 'a', '10:25', [], false), NOW)).toBe('Every day · off');
    expect(pickedDays({ 0: true, 3: true, 1: false })).toEqual([0, 3]);
  });
  it('add, save, delete, on/off, sorted', () => {
    expect(addReminder([], ' ', '10:00', [])).toEqual({ ok: false, toast: 'Add a name and a time' });
    const a = addReminder([], ' Pills ', '21:00', [], 1000);
    expect(a).toEqual({
      ok: true,
      list: [{ id: 'rs', label: 'Pills', time: '21:00', days: [], on: true }],
      toast: 'Reminder added',
    });
    const list = a.ok ? a.list : [];
    const off = setReminderOn(list, 'rs', false);
    const sv = saveReminder(off, 'rs', 'Pills 2', '08:00', [1]);
    expect(sv.ok && sv.list[0]).toEqual({ id: 'rs', label: 'Pills 2', time: '08:00', days: [1], on: true });
    expect(sv.ok && sv.toast).toBe('Reminder saved');
    expect(deleteReminder(list, 'rs')).toEqual({ list: [], toast: 'Reminder deleted' });
    expect(sortedReminders([rem('1', 'b', '21:00'), rem('2', 'a', '07:00')]).map((x) => x.id)).toEqual(['2', '1']);
    expect(wpRowText(true, { remind: 'hourly', gap: 30 })).toBe('Every 30 min, reminds hourly');
    expect(wpRowText(true, { remind: 'off' })).toBe('On, no reminders');
    expect(wpRowText(false, undefined)).toBe('Set up');
  });
});

describe('__remAdd', () => {
  const c = { now: NOW, alertsOn: true, newId: () => 'new' };
  it('adds a daily, weekdays or weekends reminder', () => {
    const r = remAdd([], { text: 'Iron tablet', time: '21:00', repeat: 'daily' }, c);
    expect(r.custom).toEqual([{ id: 'new', label: 'Iron tablet', time: '21:00', days: [], on: true, src: 'ai' }]);
    expect(r.toast).toBe('Reminder added');
    expect(remAdd([], { text: 'x', time: '09:00', repeat: 'weekdays' }, c).custom[0].days).toEqual([1, 2, 3, 4, 5]);
    expect(remAdd([], { text: 'x', time: '09:00', repeat: 'weekends' }, c).custom[0].days).toEqual([0, 6]);
    expect(remAdd([], { text: 'x', time: '09:00' }, { ...c, alertsOn: false }).toast).toBe(
      'Added. Turn on alerts in Settings > Reminders to get notified',
    );
  });
  it('updates by name, and renames with replaces', () => {
    const list = [rem('1', 'Pills', '21:00', [], false)];
    const u = remAdd(list, { text: 'pills', time: '22:00' }, c);
    expect(u.custom[0]).toMatchObject({ label: 'Pills', time: '22:00', on: true });
    expect(u.toast).toBe('Reminder updated');
    expect(remAdd(list, { text: 'Vitamin', time: '08:00', replaces: 'pills' }, c).custom[0].label).toBe('Vitamin');
  });
  it('one-offs become to-dos', () => {
    expect(remAdd([], { text: 'call mom', time: '18:00', repeat: 'tomorrow' }, c)).toMatchObject({
      todo: { text: 'call mom', when: 'today', time: '18:00', due: '2026-12-12' },
      toast: 'Reminder set for 18:00',
      changed: false,
    });
    expect(remAdd([], { text: 'x', time: '18:00', due: '2026-12-20' }, { ...c, alertsOn: false }).toast).toBe(
      'Saved. Turn on alerts in Settings > Reminders to get notified',
    );
  });
  it('remove', () => {
    expect(remAdd([rem('1', 'Pills', '21:00')], { text: 'pills', remove: true }, c)).toMatchObject({
      custom: [],
      toast: 'Reminder removed',
    });
    expect(remAdd([rem('1', 'Pills', '21:00')], { text: 'gym', remove: true }, c).toast).toBe(
      'No reminder with that name',
    );
  });
  it('OLD-BUG (FEATURES 40): substring both ways hits the wrong reminder', () => {
    const list = [rem('1', 'Take pills', '21:00'), rem('2', 'pills for dog', '08:00')];
    const r = remAdd(list, { text: 'pills', time: '10:00' }, c);
    expect(r.custom[0].time).toBe('10:00');
    expect(r.custom[1].time).toBe('08:00');
    expect(remAdd(list, { text: 'pills', remove: true }, c).custom).toEqual([]);
    expect(remAdd([rem('1', 'Water', '09:00')], { text: 'Water the plants', time: '18:00' }, c).custom).toHaveLength(1);
  });
});

describe('nudge card', () => {
  const base = (o: Partial<NudgeInput> = {}): NudgeInput => ({
    pastDay: false,
    wpOn: false,
    now: 600,
    total: 500,
    target: 2500,
    lastWater: 540,
    foodTimes: [],
    ...o,
  });
  it('hidden on a past day, with the water plan, or outside the waking hours', () => {
    expect(nudge(base({ pastDay: true }))).toEqual({ hidden: true });
    expect(nudge(base({ wpOn: true }))).toEqual({ hidden: true });
    expect(nudge(base({ now: 300 }))).toEqual({ hidden: true });
  });
  it('the texts', () => {
    expect(nudge(base({ total: 2500 }))).toMatchObject({ title: 'Water goal done' });
    expect(nudge(base({ now: 760 }))).toMatchObject({ title: 'Lunch in 20 min' });
    expect(nudge(base({ now: 560, foodTimes: [520] }))).toEqual({
      hidden: false,
      title: 'Good time for ~250 ml',
      sub: 'Your meal was 40 min ago. A glass now settles well.',
    });
    expect(nudge(base({ lastWater: null }))).toMatchObject({
      title: 'No water yet today',
      sub: 'Start with a glass (about 250 ml).',
    });
    expect(nudge(base({ now: 700, lastWater: 540, gap: { gap: 90, reasons: ['you are behind'] } }))).toMatchObject({
      title: 'Time for ~250 ml',
      sub: 'You are behind. It has been 2h 40m since your last water.',
    });
    expect(nudge(base({ now: 600, lastWater: 580, total: 2400 }))).toEqual({
      hidden: false,
      title: 'On track',
      sub: 'Next glass around 11:10. 100 ml to go.',
    });
  });
});

describe('water alert guards (every sip gets an alert, but never too close, too soon or at night)', () => {
  const base = (o: Partial<SchedCtx> = {}): SchedCtx =>
    ({
      now: 600,
      wake: 390,
      bed: 1380,
      target: 2500,
      total: 500,
      activity: 'moderate',
      goals: [],
      texts: [],
      lastWater: null,
      ...o,
    }) as SchedCtx;
  const at = (h: number, m = 0) => new Date(2026, 11, 11, h, m).getTime();
  const nowMs = at(10);
  const it2 = (h: number, m: number, tag: string) => ({ at: at(h, m), title: 't', body: 'b', tag });
  it('keeps one water or bottle alert per 15 minutes, the earlier one', () => {
    const out = waterGuards(
      [it2(11, 0, 'water'), it2(11, 10, 'water'), it2(11, 20, 'water'), it2(11, 25, 'bp1')],
      base(),
      nowMs,
    );
    expect(out.map((x) => new Date(x.at).getMinutes())).toEqual([0, 20]);
  });
  it('drops a sip alert within 20 minutes of the last water log, but not a bottle step', () => {
    const out = waterGuards(
      [it2(10, 5, 'water'), it2(10, 10, 'bp1'), it2(10, 30, 'water')],
      base({ lastWater: 595 }),
      nowMs,
    );
    expect(out.map((x) => x.tag + new Date(x.at).getMinutes())).toEqual(['bp110', 'water30']);
  });
  it('no water alerts between bedtime and wake time', () => {
    const out = waterGuards([it2(23, 30, 'water'), it2(2, 0, 'water'), it2(22, 0, 'water')], base(), nowMs);
    expect(out.map((x) => new Date(x.at).getHours())).toEqual([22]);
  });
  it('never touches reminders, to-dos or medicines', () => {
    const out = waterGuards(
      [it2(11, 0, 'water'), it2(11, 1, 'c1'), it2(11, 2, 'td9'), it2(23, 59, 'med1')],
      base(),
      nowMs,
    );
    expect(out.length).toBe(4);
  });
});
