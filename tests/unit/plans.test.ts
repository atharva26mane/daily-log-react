// Plans (FEATURES 10). The old tests/plan-tests.js covers the wp2 water engine (another area), so these are new cases
// written from the old plans block. Deferred to Phase 4: the plans sheet, the AI plan card, "Adjust with AI" opening chat.
import { describe, expect, it } from 'vitest';
import {
  activePlans,
  addStep,
  adjustPrompt,
  createPlan,
  deletePlan,
  deleteStep,
  okDate,
  planAdd,
  planCardLine,
  planClean,
  planCtx,
  planDiff,
  planNice,
  planStrip,
  progress,
  propLabelPlan,
  stepToTodo,
  toggleStep,
  type PlanItem,
  type TodoAddFn,
} from '../../src/lib/plans';

const NOW = new Date(2026, 11, 11, 10, 0); // Fri 11 Dec
let n = 0;
const id = () => 'p' + ++n;
const raw = (o: Record<string, unknown> = {}) => ({
  title: '  Run 5k  ',
  why: 'health',
  how: 'slowly',
  due: '2027-01-31',
  steps: [
    { text: ' buy shoes ', due: '2026-12-11' },
    { text: 'first run', due: '2026-12-12' },
    { text: 'week 2', due: '2026-12-20' },
    { text: '' },
    null,
  ],
  ...o,
});
const todoAdd: TodoAddFn = (text) => ({ id: 'td-' + text });

describe('dates', () => {
  it('nice names', () => {
    expect(planNice('2026-12-11', NOW)).toBe('today');
    expect(planNice('2026-12-12', NOW)).toBe('tomorrow');
    expect(planNice('2026-12-10', NOW)).toBe('yesterday');
    expect(planNice('2026-12-15', NOW)).toBe('Tuesday');
    expect(planNice('2026-12-18', NOW)).toBe('18 Dec');
    expect(planNice('junk', NOW)).toBe('');
    expect(planNice('2026-12-12', new Date(2026, 11, 12, 3, 0))).toBe('tomorrow');
    expect(okDate('2026-02-30')).toBe(true);
    expect(planDiff('2026-03-28', '2026-03-30')).toBe(2);
  });
});

describe('clean', () => {
  it('limits and empty steps', () => {
    const c = planClean(raw(), id);
    expect(c?.title).toBe('Run 5k');
    expect(c?.steps.map((s) => s.text)).toEqual(['buy shoes', 'first run', 'week 2']);
    expect(c?.steps[0]).toMatchObject({ due: '2026-12-11', done: false });
    const long = planClean(
      raw({
        title: 'x'.repeat(80),
        why: 'y'.repeat(200),
        steps: Array.from({ length: 12 }, (_, i) => ({ text: 's' + i + 'z'.repeat(120), due: 'bad' })),
      }),
      id,
    );
    expect(long?.title).toHaveLength(60);
    expect(long?.why).toHaveLength(160);
    expect(long?.steps).toHaveLength(10);
    expect(long?.steps[0].text).toHaveLength(100);
    expect(long?.steps[0].due).toBe('');
  });
  it('unusable', () => {
    expect(planClean(null)).toBeNull();
    expect(planClean({ title: ' ', steps: [{ text: 'a' }, { text: 'b' }] })).toBeNull();
    expect(planClean({ title: 'a', steps: [{ text: 'a' }] })).toBeNull();
  });
});

describe('add', () => {
  it('adds on top, steps due today or tomorrow go to the to-dos', () => {
    const r = planAdd([], raw(), { now: NOW, newId: id, todoAdd });
    expect(r?.plans).toHaveLength(1);
    expect(r?.added).toBe(2);
    expect(r?.toast).toBe('Plan added and 2 steps in your to-dos');
    expect(r?.plan.steps.map((s) => s.todoId)).toEqual(['td-buy shoes', 'td-first run', undefined]);
    expect(
      planAdd([], raw({ steps: [{ text: 'a', due: '2026-12-13' }, { text: 'b' }] }), { now: NOW, newId: id, todoAdd })
        ?.toast,
    ).toBe('Plan added');
    expect(
      planAdd([], raw({ steps: [{ text: 'a', due: '2026-12-11' }, { text: 'b' }] }), { now: NOW, newId: id, todoAdd })
        ?.toast,
    ).toBe('Plan added and 1 step in your to-dos');
  });
  it('replaces merges and keeps done steps; max 12 plans', () => {
    const first = planAdd([], raw(), { now: NOW, newId: id })?.plans as PlanItem[];
    first[0].steps[0].done = true;
    const r = planAdd(
      first,
      raw({ title: 'Run 10k', replaces: 'RUN 5K', steps: [{ text: 'Buy shoes' }, { text: 'long run' }] }),
      { now: NOW, newId: id },
    );
    expect(r?.plans).toHaveLength(1);
    expect(r?.plan.title).toBe('Run 10k');
    expect(r?.plan.steps[0]).toMatchObject({ text: 'Buy shoes', done: true, id: first[0].steps[0].id });
    let list: PlanItem[] = [];
    for (let i = 0; i < 12; i++)
      list = (planAdd(list, raw({ title: 'P' + i }), { now: NOW, newId: id }) as { plans: PlanItem[] }).plans;
    expect(list).toHaveLength(12);
    expect(list[0].title).toBe('P11');
    expect(planAdd(list, raw({ title: 'P12' }), { now: NOW, newId: id })).toBeNull();
  });
  it('OLD-BUG: a raw object with a title and steps is used when cleaning fails', () => {
    const r = planAdd(
      [],
      { title: 'Solo', steps: [{ id: 's', text: 'one', due: '', done: false }] },
      { now: NOW, newId: id },
    );
    expect(r?.plan.title).toBe('Solo');
    expect(r?.plan.steps).toHaveLength(1);
    expect(planAdd([], { title: 'No steps' }, { now: NOW })).toBeNull();
  });
});

describe('progress and text', () => {
  const mk = (): PlanItem => (planAdd([], raw(), { now: NOW, newId: id, todoAdd }) as { plan: PlanItem }).plan;
  it('a ticked to-do counts as a done step (without changing the plan)', () => {
    const p = mk();
    const todos = [{ id: 'td-buy shoes', done: true }];
    expect(progress(p, todos)).toEqual({ n: 3, d: 1, pct: 33 });
    expect(p.steps[0].done).toBe(false);
  });
  it('AI lines, strip and card line', () => {
    const p = mk();
    expect(planCtx([p])).toBe('PLANS:\n- "Run 5k" 0/3 steps done, goal date 2027-01-31. Next: buy shoes');
    expect(planCtx([])).toBe('PLANS: (none)');
    expect(planStrip([p], [])).toEqual({ title: 'Run 5k · 0%', sub: 'Next: buy shoes' });
    expect(planStrip([p, mk()], [])?.title).toBe('2 plans · Run 5k 0%');
    expect(planStrip([], [])).toEqual({ title: 'Plans', sub: 'Plan a big goal with the AI' });
    expect(planStrip([{ ...p, doneAt: 1 }], [])).toEqual({ title: 'Plans', sub: 'All plans done. Start a new goal' });
    expect(planStrip([p], [], true)).toBeNull();
    expect(planCardLine(p, [], NOW)).toBe('0 of 3 steps · goal 31 Jan · Next: buy shoes');
    expect(propLabelPlan({ plan: { steps: [1, 2], due: '2026-12-12', replaces: 'Old' } }, NOW)).toBe(
      'Plan · 2 steps · by tomorrow · changes "Old"',
    );
    expect(adjustPrompt(p)).toBe('Change my plan "Run 5k": ');
  });
  it('tick all steps: plan complete; un-tick opens it again and unlinks a done to-do', () => {
    const p = mk();
    const todos = [{ id: 'td-buy shoes', done: true }];
    toggleStep(p, p.steps[1].id, todos, NOW);
    const last = toggleStep(p, p.steps[2].id, todos, NOW);
    expect(last.toast).toBe('Plan complete. Well done');
    expect(p.doneAt).toBe(NOW.getTime());
    expect(activePlans([p])).toHaveLength(0);
    toggleStep(p, p.steps[0].id, todos, NOW);
    expect(p.steps[0]).toMatchObject({ done: false, todoId: '' });
    expect(p.doneAt).toBe(0);
  });
  it('step to to-do: past due days become today', () => {
    const p = mk();
    const st = { ...p.steps[2], due: '2026-12-01', todoId: undefined };
    expect(stepToTodo(st, NOW, todoAdd)).toEqual({ toast: 'Added to your to-dos for today' });
    expect(st.todoId).toBe('td-week 2');
    expect(stepToTodo({ ...st, due: '2026-12-15' }, NOW, todoAdd)?.toast).toBe('Added to your to-dos for Tuesday');
    expect(stepToTodo(st, NOW, () => null)).toBeNull();
  });
  it('create, add / delete step, delete plan', () => {
    expect(createPlan([], ' a ', '', NOW)).toEqual({ ok: false, toast: 'Give the plan a name' });
    const c = createPlan([], 'Learn guitar', 'bad', NOW, id);
    expect(c.ok && c.plan).toMatchObject({ title: 'Learn guitar', due: '', steps: [], doneAt: 0 });
    const p = (c as { plan: PlanItem }).plan;
    expect(addStep(p, '  ', id)).toBe(false);
    expect(addStep(p, 'chords', id)).toBe(true);
    deleteStep(p, p.steps[0].id);
    expect(p.steps).toEqual([]);
    expect(deletePlan([p], p.id)).toEqual({ plans: [], toast: 'Plan deleted' });
  });
});
