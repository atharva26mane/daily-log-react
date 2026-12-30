// Edge cases for the AI's reminder, to-do and plan helpers: water gap, duplicate names, days kept on update,
// one-time updates, the median suggestion without times, time range checks and plan validation.
import { describe, expect, it } from 'vitest';
import type { AllData, CustomReminder, Plan, Settings } from '../../src/lib/storage/types';
import { remAdd, remSuggest } from '../../src/lib/ai/reminders';
import { todoAdd } from '../../src/lib/ai/todoAdd';
import { planAdd } from '../../src/lib/ai/plans';
import { getTodayKey, shiftDateKey } from '../../src/lib/time/day';

const NOW = new Date(2026, 11, 30, 12, 0);
const K = getTodayKey(NOW);
const env = { now: NOW, rand: () => 0.5, alertsOn: true };
const S = (partial: Partial<Settings>): Settings => partial as Settings;
const rem = (id: string, label: string, time: string, days: number[] = []): CustomReminder => ({
  id,
  label,
  time,
  days,
  on: true,
});

describe('water reminder changes', () => {
  it('"every 2 hours" changes the built-in water reminder and adds no custom one', () => {
    const base = S({ reminders: { water: { on: true, mode: 'smart' }, custom: [rem('a', 'Vitamin C', '08:30')] } });
    const r = remAdd(base, { text: 'water every 2 hours', time: '', replaces: 'water' }, env);
    expect(r.settings.reminders!.water).toEqual({ on: true, mode: '120' });
    expect(r.settings.reminders!.custom).toEqual([rem('a', 'Vitamin C', '08:30')]);
    expect(r.toast).toBe('Water reminder set to every 2 hours');
  });
  it('asks for a gap when no number is given, and changes nothing', () => {
    const base = S({ reminders: { water: { on: true, mode: 'smart' }, custom: [] } });
    const r = remAdd(base, { text: 'water', time: '', replaces: 'water' }, env);
    expect(r.settings).toBe(base);
    expect(r.toast).toMatch(/every 1, 2 or 3 hours/);
  });
});

it('water 10 is not a gap Settings has: asks; water at a clock time is an ordinary reminder', () => {
  const base = S({ reminders: { water: { on: true, mode: 'smart' }, custom: [] } });
  expect(remAdd(base, { text: 'water 10', time: '', replaces: 'water' }, env).settings).toBe(base);
  expect(remAdd(base, { text: 'Water', time: '21:00', repeat: 'daily' }, env).settings.reminders!.custom).toHaveLength(
    1,
  );
});

describe('removing and updating reminders with the same name', () => {
  const two = S({
    reminders: { custom: [rem('t1', 'Tea', '08:30', [1, 2]), rem('t2', 'Tea', '17:00')] },
  });
  it('two "Tea" reminders: the time picks the one to remove', () => {
    const r = remAdd(two, { text: 'Tea', time: '17:00', remove: true }, env);
    expect(r.toast).toBe('Reminder removed');
    expect(r.settings.reminders!.custom).toEqual([rem('t1', 'Tea', '08:30', [1, 2])]);
  });
  it('two "Tea" reminders with no time: asks, and removes nothing', () => {
    const r = remAdd(two, { text: 'Tea', time: '', remove: true }, env);
    expect(r.settings).toBe(two);
    expect(r.toast).toMatch(/More than one reminder called "Tea"/);
  });
  it('an update with no repeat keeps the existing days', () => {
    const base = S({ reminders: { custom: [rem('s', 'Stretch', '07:00', [1, 2, 3])] } });
    const r = remAdd(base, { text: 'Stretch', time: '19:00' }, env);
    expect(r.toast).toBe('Reminder updated');
    expect(r.settings.reminders!.custom![0]).toMatchObject({ time: '19:00', days: [1, 2, 3] });
  });
  it('an update with a repeat replaces the days', () => {
    const base = S({ reminders: { custom: [rem('s', 'Stretch', '07:00', [1, 2, 3])] } });
    const r = remAdd(base, { text: 'Stretch', time: '19:00', repeat: 'weekends' }, env);
    expect(r.settings.reminders!.custom![0].days).toEqual([0, 6]);
  });
  it('a one-time request never moves the repeating reminder of that name', () => {
    const base = S({ reminders: { custom: [rem('v', 'Vitamin C', '08:30', [])] } });
    const r = remAdd(base, { text: 'Vitamin C', time: '09:00', repeat: 'today' }, env);
    expect(r.settings.reminders!.custom).toEqual([rem('v', 'Vitamin C', '08:30', [])]);
    expect(r.settings.todos).toHaveLength(1);
  });
});

describe('median suggestion ignores entries with no time', () => {
  it('an entry with no time is not counted as 00:00', () => {
    const data: AllData = {};
    const times = ['08:00', '', '08:20'];
    [0, 1, 2].forEach((i) => {
      data[shiftDateKey(K, -i)] = [
        { id: 'm' + i, text: 'vitamin d3', cat: 'medicines', time: times[i], createdAt: i } as never,
      ];
    });
    const sg = remSuggest(data, S({}), null, NOW);
    expect(sg).not.toBeNull();
    // the two timed entries are 08:00 and 08:20; the median is 08:20 (with 00:00 it would be 08:00)
    expect(sg!.time).toBe('08:20');
  });
  it('no suggestion when none of the entries has a time', () => {
    const data: AllData = {};
    [0, 1, 2].forEach((i) => {
      data[shiftDateKey(K, -i)] = [
        { id: 'm' + i, text: 'vitamin d3', cat: 'medicines', time: '', createdAt: i } as never,
      ];
    });
    expect(remSuggest(data, S({}), null, NOW)).toBeNull();
  });
});

describe('to-do times and daily to-dos', () => {
  it('a time out of range is rejected', () => {
    const r = todoAdd({}, 'Drink tea', 'today', '25:61', '', env);
    expect(r.todo!.time).toBe('');
    expect(todoAdd({}, 'Drink tea', 'today', '23:59', '', env).todo!.time).toBe('23:59');
  });
  it('re-adding an existing daily to-do with a new time updates its time', () => {
    const first = todoAdd({}, 'Stretch', 'daily', '08:00', '', env);
    const again = todoAdd(first.settings, 'Stretch', 'daily', '09:30', '', env);
    expect(again.settings.todoDaily!.length).toBe(1);
    expect(again.settings.todoDaily![0].time).toBe('09:30');
    expect(again.todo!.time).toBe('09:30');
    expect(again.settings.todos!.filter((t) => t.daily).every((t) => t.time === '09:30')).toBe(true);
  });
  it('re-adding a daily with an out-of-range time keeps the old time', () => {
    const first = todoAdd({}, 'Stretch', 'daily', '08:00', '', env);
    const again = todoAdd(first.settings, 'Stretch', 'daily', '25:61', '', env);
    expect(again.settings.todoDaily![0].time).toBe('08:00');
  });
});

describe('plans made in chat', () => {
  const raw = (steps: unknown[]) => ({ title: 'Gain 3 kg', steps });

  it('fewer than 2 valid steps is rejected with a message and nothing is saved', () => {
    const r = planAdd({}, raw([{ text: 'one' }, null, 5]), env);
    expect(r.plan).toBeNull();
    expect(r.settings.plans).toBeUndefined();
    expect(r.toast).toBe('A plan needs a title and at least 2 steps.');
  });
  it('invalid output is never saved as it is', () => {
    const r = planAdd({}, { title: 'x', steps: [null, { text: 'a' }] }, env);
    expect(r.plan).toBeNull();
    expect(r.settings.plans).toBeUndefined();
  });
  it('malformed steps do not crash and the valid ones are kept', () => {
    const r = planAdd({}, raw([null, { text: 'Eat more' }, 'junk', { text: 'Sleep 8 h' }]), env);
    expect(r.plan!.steps.map((s) => s.text)).toEqual(['Eat more', 'Sleep 8 h']);
  });
  it('up to 50 steps are kept without a trim note', () => {
    const r = planAdd({}, raw(Array.from({ length: 12 }, (_, i) => ({ text: 'step ' + i }))), env);
    expect(r.plan!.steps.length).toBe(12);
    expect(r.toast).toBe('Plan added');
  });
  it('more than 50 steps are trimmed to 50 and the user is told', () => {
    const r = planAdd({}, raw(Array.from({ length: 55 }, (_, i) => ({ text: 'step ' + i }))), env);
    expect(r.plan!.steps.length).toBe(50);
    expect(r.toast).toBe('Plan added. Only the first 50 steps were kept');
  });
  it('a 0-step stored plan is not treated as finished, so it keeps its room', () => {
    const empty = (i: number): Plan =>
      ({ id: 'e' + i, title: 'Empty ' + i, why: '', how: '', due: '', steps: [], created: 1, doneAt: 0 }) as Plan;
    const full = S({ plans: Array.from({ length: 12 }, (_, i) => empty(i)) });
    const r = planAdd(full, raw([{ text: 'a' }, { text: 'b' }]), env);
    expect(r.plan).toBeNull();
    expect(r.toast).toBe('You have 12 plans already. Finish or delete one first.');
  });
});
