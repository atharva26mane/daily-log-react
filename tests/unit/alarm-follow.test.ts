// After each action the alarm list and the widget data are the ones for the new state (the real builders).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  currentSchedule,
  currentWidgetSummary,
  phoneSummary,
  createNative,
  type NativeDeps,
} from '../../src/app/native';
import { addQuickWater } from '../../src/app/quickWater';
import { bottleStart, bottleStepDrank } from '../../src/features/water/actions';
import { deleteById, undoDelete } from '../../src/features/today/actions';
import { tickTodo } from '../../src/features/todos/model';
import { createWebSchedule } from '../../src/lib/reminders/webSchedule';
import type { ScheduleItem } from '../../src/lib/reminders/schedule';
import { saveCheckin } from '../../src/lib/waterPlan/v2/ui';
import { store } from '../../src/lib/storage/store';
import type { Entry, Settings } from '../../src/lib/storage/types';
import { fakeDb } from './fake-sched-db';

const DAY = '2026-12-24';
const T = (h: number, m = 0, s = 0, d = 24) => new Date(2026, 11, d, h, m, s);
const end = T(4, 0, 0, 25).getTime();
const list = (phone = true) => currentSchedule(new Date(), phone);
const water = () => list().filter((x) => x.tag === 'water' && x.at < end);
const tag = (t: string) => list().filter((x) => x.tag === t);
const food = (time: string, at: Date): Entry => ({ id: 'f', text: 'Rice', cat: 'food', time, createdAt: at.getTime() });
const base = {
  waterTarget: 2500,
  profile: { wake: '06:30', bed: '23:00' },
  wp2: { on: true },
  bottle: { size: 1000 },
  mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
  reminders: {
    water: { on: true, mode: 'smart' },
    custom: [
      { id: 'r1', label: 'Vitamins', time: '21:00', days: [], on: true },
      { id: 'r2', label: 'Tablet', time: '13:20', days: [], on: true, meal: { meal: 'lunch', rel: 'after', gap: 20 } },
    ],
  },
  todos: [{ id: 'k1', text: 'Call', when: 'today', due: DAY, time: '17:00', done: false, created: 1 }],
};
const set = (data: Record<string, Entry[]> = {}, more: Record<string, unknown> = {}) =>
  store.commit({ data, settings: { ...base, ...more } as unknown as Settings });
/** No alert twice, none in the past, in time order. */
function sound() {
  const l = list();
  const k = l.map((x) => x.at + x.tag);
  expect(new Set(k).size).toBe(k.length);
  expect(l.every((x) => x.at > Date.now() && Number.isFinite(x.at))).toBe(true);
  expect(l.map((x) => x.at)).toEqual([...l].map((x) => x.at).sort((p, q) => p - q));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T(10));
  localStorage.clear();
  set();
});
afterEach(() => {
  sound();
  vi.useRealTimers();
});

describe('alarms after each action', () => {
  it('water: the next sip moves, undo brings it back, nothing more today after the goal', () => {
    const before = water().map((x) => x.at + x.title);
    expect(before.length).toBeGreaterThan(3);
    addQuickWater(500);
    expect(water().map((x) => x.at + x.title)).not.toEqual(before);
    expect(water()[0].at).toBeGreaterThanOrEqual(T(10, 20).getTime());
    deleteById(store.data[DAY][0].id);
    expect(water().map((x) => x.at + x.title)).toEqual(before);
    undoDelete();
    addQuickWater(2000);
    expect(water()).toEqual([]);
    expect(tag('cr1')).not.toHaveLength(0);
    store.patchSettings({ waterTarget: 4000 });
    expect(water().length).toBeGreaterThan(0);
  });
  it('bottle: a step done leaves the list; a finished bottle rings no more', () => {
    bottleStart();
    const steps = () => list().filter((x) => /^bp\d/.test(x.tag));
    const n = steps().length;
    expect(n).toBeGreaterThan(1);
    bottleStepDrank(); // the first sip is due at the start, so it has no alert
    expect(steps()).toHaveLength(n);
    bottleStepDrank();
    expect(steps().length).toBeLessThan(n);
    bottleStepDrank(1000);
    expect(steps()).toEqual([]);
    expect(tag('bottle')).toEqual([]);
    expect(water().length).toBeGreaterThan(0);
  });
  it('to-do: done takes its alert and the evening nudge away, undone brings them back', () => {
    expect([tag('tk1').length, tag('todo-pm').length]).toEqual([1, 1]);
    tickTodo('k1');
    expect([tag('tk1').length, tag('todo-pm').length]).toEqual([0, 0]);
    tickTodo('k1');
    expect(tag('tk1')).toHaveLength(1);
    vi.advanceTimersByTime(1000);
  });
  it('after midnight the morning nudge counts the coming day', () => {
    vi.setSystemTime(T(0, 30, 0, 25));
    set({}, { todos: [{ ...base.todos[0], due: '2026-12-25', time: '' }] });
    expect(tag('todo-am').map((x) => x.at)).toEqual([T(7, 15, 0, 25).getTime()]);
    expect(tag('todo-pm')).toHaveLength(1);
  });
  it('check-in answers change the plan alerts', () => {
    const before = JSON.stringify(water());
    store.commit({
      settings: saveCheckin(store.settings, { sleep: 2, urine: 3, thirst: 2, activity: 2 }, DAY, Date.now()),
    });
    expect(JSON.stringify(water())).not.toBe(before);
  });
  it('meal-linked: follows the meal; an early lunch logged late still rings', () => {
    vi.setSystemTime(T(12, 40));
    set({ [DAY]: [food('12:30', T(12, 40))] });
    expect(tag('cr2')[0].at).toBe(T(12, 50).getTime());
    // eaten at 12:00, logged at 12:40: 12:20 has passed, 13:20 is cancelled
    set({ [DAY]: [food('12:00', T(12, 40))] });
    expect(tag('cr2')[0].at).toBe(T(12, 42).getTime());
    // the usual reminder had rung already: not again today
    vi.setSystemTime(T(13, 30));
    set({ [DAY]: [food('12:50', T(13, 30))] });
    expect(tag('cr2').every((x) => x.at > end)).toBe(true);
  });
  it('older smart water: a bedtime after midnight and a bad last time still give alerts', () => {
    const w1 = { id: 'x', text: '200 ml', cat: 'water', time: 'bad', createdAt: 1 };
    set({ [DAY]: [w1] }, { wp2: { on: false }, waterPlan: { on: false }, profile: { wake: '07:00', bed: '00:30' } });
    expect(water().length).toBeGreaterThan(2);
  });
});

describe('widget data after each action', () => {
  it('water, goal, to-dos and broken rows', () => {
    addQuickWater(500);
    let s = currentWidgetSummary(0);
    expect([s.waterMl, s.goal, s.done, s.total, s.todos]).toEqual([500, 2500, 0, 1, ['17:00  Call']]);
    expect((phoneSummary(new Date()) as { drunk: number }).drunk).toBe(500);
    store.patchSettings({ waterTarget: 3000, todos: [null as never, ...store.settings.todos!] });
    tickTodo('k1');
    s = currentWidgetSummary(0);
    expect([s.goal, s.done, s.todos]).toEqual([3000, 1, []]);
    vi.advanceTimersByTime(1000);
    vi.setSystemTime(T(4, 0, 30, 25));
    expect([currentWidgetSummary(0).day, currentWidgetSummary(0).waterMl]).toEqual(['2026-12-25', 0]);
  });
  it('a send the phone did not take goes out again', async () => {
    let fail = true;
    const update = vi.fn(async () => {
      if (fail) throw new Error('no');
    });
    const api = createNative({ widget: { update }, unseenSnippets: () => 0 } as unknown as NativeDeps);
    api.pushWidget();
    await vi.advanceTimersByTimeAsync(0);
    fail = false;
    api.pushWidget();
    await vi.advanceTimersByTimeAsync(0);
    api.pushWidget();
    expect(update).toHaveBeenCalledTimes(2);
  });
});

describe('website alerts', () => {
  const make = (get: () => ScheduleItem[]) => {
    const f = fakeDb();
    const w = createWebSchedule({
      db: () => f.db,
      me: () => ({ uid: 'u', status: 'approved' }),
      alertsHere: () => true,
      schedule: get,
    });
    return { w, calls: f.calls };
  };
  const it1 = (n: number) => ({ at: Date.now() + n * 60000, title: 't' + n, body: '', tag: 'x' });
  it('two sends at once write one list, the newest', async () => {
    let l = [it1(5)];
    const { w, calls } = make(() => l);
    const p = w.push();
    l = [it1(9)];
    await Promise.all([p, w.push()]);
    expect(calls.map((c) => c.op)).toEqual(['delete', 'insert', 'delete', 'insert']);
    expect(calls[3].rows![0].title).toBe('t9');
  });
  it('an alert due right now is left for the server', async () => {
    const { w, calls } = make(() => [it1(5)]);
    await w.push();
    expect(calls[0].gt).toEqual(['due_at', new Date(Date.now() + 5000).toISOString()]);
  });
});
