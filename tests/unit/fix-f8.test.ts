import { describe, expect, it } from 'vitest';
import { remAdd } from '../../src/lib/ai/reminders';
import { remAdd as cardRemAdd } from '../../src/lib/reminders';
import { AI_ACTIONS } from '../../src/lib/ai/actions';
import { MAX_PLANS, planAdd } from '../../src/lib/ai/plans';
import { mealParse } from '../../src/lib/ai/meals';
import { categoryState } from '../../src/lib/categories/categories';
import type { ActionPlan } from '../../src/lib/ai/actions';
import type { AiEnv, AiWorld } from '../../src/lib/ai/types';
import type { CustomReminder, Plan, Settings } from '../../src/lib/storage/types';

const now = new Date(2026, 11, 29, 15, 0);
const env = { now, alertsOn: true };
const rem = (id: string, label: string): CustomReminder => ({ id, label, time: '09:00', days: [], on: true });
const custom = (s: Settings) => s.reminders!.custom!.map((x) => x.label);
const world = (settings: Settings) => ({ settings, data: {}, ui: {} }) as unknown as AiWorld;

describe('reminder names', () => {
  const s: Settings = { reminders: { custom: [rem('1', 'Tea'), rem('2', 'Steam'), rem('3', 'Vitamin D')] } };
  it('removes only the named one, refuses empty and ambiguous', () => {
    for (const text of ['tea', 'tea reminder']) {
      expect(custom(remAdd(s, { text, time: '', remove: true }, env).settings)).toEqual(['Steam', 'Vitamin D']);
    }
    expect(custom(remAdd(s, { text: '', time: '', remove: true }, env).settings)).toHaveLength(3);
    const two = [rem('1', 'Green tea'), rem('2', 'Black tea')];
    const r = cardRemAdd(two, { text: 'tea', remove: true }, env);
    expect(r.custom).toHaveLength(2);
    expect(r.toast).toContain('Green tea, Black tea');
  });
  it('adding "Vitamin" keeps "Vitamin D"', () => {
    const r = remAdd(s, { text: 'Vitamin', time: '10:00', repeat: 'daily' }, env);
    expect(custom(r.settings)).toEqual(['Tea', 'Steam', 'Vitamin D', 'Vitamin']);
  });
});

describe('past one-off times', () => {
  it('moves "today at 9" at 15:00 to tomorrow and says so', () => {
    const r = remAdd({}, { text: 'x', time: '09:00', repeat: 'today' }, env);
    expect(r.settings.todos![0].due).toBe('2026-12-30');
    expect(r.toast).toContain('09:00 tomorrow');
  });
  it('9am said at 1:30am is this morning', () => {
    const r = cardRemAdd([], { text: 'x', time: '09:00', repeat: 'today' }, { ...env, now: new Date(2026, 11, 29, 1, 30) });
    expect(r.todo!.due).toBe('2026-12-29');
    expect(r.toast).toContain('09:00 today');
  });
});

describe('AI actions', () => {
  const run = (name: string, args: object, w: AiWorld) =>
    (AI_ACTIONS[name].plan(args as never, w, env as unknown as AiEnv) as ActionPlan).run(w);
  it('deleting a daily to-do removes its pattern, undo restores it', () => {
    const w = world({
      todos: [{ id: 't', text: 'walk', when: 'today', due: '2026-12-29', time: '', done: false, created: 1, daily: 'd' }],
      todoDaily: [{ id: 'd', text: 'walk', time: '' }],
    });
    const r = run('todo_delete', { ref: { t: 'todo', id: 't' } }, w);
    expect(r.world.settings.todoDaily).toEqual([]);
    expect(r.undo(r.world).settings).toEqual(w.settings);
  });
  it('a new time ends the meal link, undo restores it', () => {
    const meal = { meal: 'lunch' as const, rel: 'after' as const, gap: 20 };
    const w = world({ reminders: { custom: [{ ...rem('1', 'Lunch pill'), meal }] } });
    const r = run('reminder_edit', { ref: { t: 'rem', id: '1' }, time: '18:00' }, w);
    expect(r.world.settings.reminders!.custom![0].meal).toBeUndefined();
    expect(r.undo(r.world).settings.reminders!.custom![0].meal).toEqual(meal);
  });
});

describe('a full plan list', () => {
  const plan = (i: number, doneAt = 0): Plan => ({
    id: 'p' + i,
    title: 'P' + i,
    why: '',
    how: '',
    due: '',
    created: i,
    doneAt,
    steps: [{ id: 's', text: 'a', due: '', done: false }],
  });
  const raw = { title: 'New', steps: [{ text: 'a' }, { text: 'b' }] };
  const list = Array.from({ length: MAX_PLANS }, (_, i) => plan(i));
  it('refuses when nothing is finished', () => {
    const r = planAdd({ plans: list }, raw, env);
    expect(r.plan).toBeNull();
    expect(r.settings.plans).toHaveLength(MAX_PLANS);
    expect(r.toast).toContain('Finish or delete');
  });
  it('drops a finished one', () => {
    const r = planAdd({ plans: [plan(99, 5), ...list.slice(1)] }, raw, env);
    expect(r.settings.plans!.map((p) => p.title)).not.toContain('P99');
    expect(r.settings.plans).toHaveLength(MAX_PLANS);
  });
});

describe('food not eaten yet', () => {
  it('is not logged', () => {
    for (const t of ["haven't had 2 idlis and chai", 'didn’t drink coffee and tea', 'going to eat 2 idlis and chai'])
      expect(mealParse(t, categoryState({}), {}, now)).toBeNull();
    expect(mealParse('had 2 idlis and chai', categoryState({}), {}, now)!.items).toHaveLength(2);
  });
});
