import { describe, expect, it } from 'vitest';
import { planAdd, settlePlans, type PlanItem } from '../../src/lib/plans/plans';
import {
  addTodo,
  deleteTodo,
  ensureDaily,
  moveTodo,
  swipeDeleteTodo,
  undoTodoDelete,
  type TodoItem,
} from '../../src/lib/todos';

const NOW = new Date(2026, 11, 11, 10);
let n = 0;
const ctx = { now: NOW, newId: () => 'id' + ++n };
const daily = () => addTodo({}, 'read 5 pages', 'daily', '', '', ctx);

describe('every-day to-dos', () => {
  it('a swiped one stays away today, Undo gives one, tomorrow it is back', () => {
    const a = daily();
    const sw = swipeDeleteTodo(a.state, a.todo!.id, NOW);
    expect(ensureDaily(sw.state, ctx).state.todos).toHaveLength(0);
    const un = undoTodoDelete(sw.state, sw.undo!, NOW);
    expect(ensureDaily(un, ctx).state.todos).toHaveLength(1);
    expect(ensureDaily(sw.state, { ...ctx, now: new Date(2026, 11, 12, 10) }).state.todos).toHaveLength(1);
    expect(addTodo(sw.state, 'read 5 pages', 'daily', '', '', ctx).state.todos).toHaveLength(1);
  });
  it('deleting an old done row keeps the routine', () => {
    const a = daily();
    const old: TodoItem = { ...a.todo!, id: 'old', due: '2026-12-09', done: true, doneAt: NOW.getTime() - 2 * 864e5 };
    const r = deleteTodo({ ...a.state, todos: [...a.state.todos, old] }, 'old', NOW);
    expect(r.state.todoDaily).toHaveLength(1);
    expect(r.toast).toBe('Deleted');
  });
  it('"Every day" on the same text does not duplicate', () => {
    const a = daily();
    const b = addTodo(a.state, 'Read 5 pages', 'tomorrow', '', '', ctx);
    const m = moveTodo(b.state, b.todo!.id, 'daily', ctx);
    expect(m.state.todoDaily).toHaveLength(1);
    expect(m.state.todos).toHaveLength(1);
  });
  it('only a leading or trailing marker makes it daily', () => {
    expect(addTodo({}, 'Read The Daily Telegraph', 'today', '', '', ctx).todo?.daily).toBeUndefined();
    expect(addTodo({}, 'daily: stretch', 'today', '', '', ctx).todo?.text).toBe('stretch');
    expect(addTodo({}, 'stretch (every day)', 'today', '', '', ctx).todo?.text).toBe('stretch');
  });
});

describe('plans follow their to-dos', () => {
  const plan: PlanItem = {
    id: 'p',
    title: 'P',
    why: '',
    how: '',
    due: '',
    created: 1,
    doneAt: 0,
    steps: [{ id: 's', text: 's', due: '', done: false, todoId: 't' }],
  };
  const open = [{ id: 't', done: false }];
  const done = [{ id: 't', done: true }];
  it('tick saves done and doneAt, pruning keeps it, un-tick takes it back', () => {
    const a = settlePlans([plan], done, open, NOW)!;
    expect(a[0].doneAt).toBe(NOW.getTime());
    expect(a[0].steps[0].done).toBe(true);
    expect(settlePlans(a, [], done, NOW)).toBeNull();
    const b = settlePlans(a, open, done, NOW)!;
    expect(b[0].doneAt).toBe(0);
    expect(b[0].steps[0].done).toBe(false);
  });
});

describe('plan limit', () => {
  const o = { title: 'New', steps: [{ text: 'a' }, { text: 'b' }] };
  const mk = (i: number, doneAt = 0): PlanItem => ({ id: 'p' + i, title: 'P' + i, why: '', how: '', due: '', created: i, doneAt, steps: [] });
  it('only finished plans make room', () => {
    const full = Array.from({ length: 12 }, (_, i) => mk(i));
    expect(planAdd(full, o, { now: NOW })).toBeNull();
    const r = planAdd([mk(99, 5), ...full.slice(1)], o, { now: NOW })!;
    expect(r.plans).toHaveLength(12);
    expect(r.plans.some((p) => p.id === 'p99')).toBe(false);
  });
});
