// Plans made in chat. The plans area owns the Plans screen; this is the AI's own pure copy of the
// old plans module's `__planClean`, `__planAdd`, `__planCtx`, `__propLabelPlan` and `nice` (old index.html
// ~8282-8326), so plan cards can be applied without the screen code.
import type { Plan, PlanStep, Settings } from '../storage/types';
import { getTodayKey, MONTHS, WEEKDAYS_LONG, type DayKey } from '../time/day';
import { dayDiff } from '../nlp/when';
import { todoAdd, type TodoEnv } from './todoAdd';
import type { CleanPlan, Proposal } from './types';

export const MAX_PLANS = 12;
/** Steps kept from one plan; more than this is trimmed and the user is told. */
export const MAX_STEPS = 50;
const PLAN_NEEDS = 'A plan needs a title and at least 2 steps.';

/** The steps of a stored plan that are real objects with text (malformed ones are skipped). */
const stepsOf = (p: Pick<Plan, 'steps'>): PlanStep[] =>
  Array.isArray(p.steps) ? p.steps.filter((x) => !!x && typeof x.text === 'string') : [];

const uid = (env: TodoEnv) => env.now.getTime().toString(36) + (env.rand || Math.random)().toString(36).slice(2, 6);
const jd = (k: string) => {
  const p = k.split('-');
  return new Date(+p[0], +p[1] - 1, +p[2], 12);
};
export const okDate = (d: unknown): d is DayKey =>
  typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(jd(d).getTime());

/** today / tomorrow / yesterday / weekday name (2-6 days ahead) / "5 Mar". */
export function niceDate(d: unknown, now: Date): string {
  if (!okDate(d)) return '';
  const n = dayDiff(getTodayKey(now), d);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  if (n > 1 && n < 7) return WEEKDAYS_LONG[jd(d).getDay()];
  const x = jd(d);
  return x.getDate() + ' ' + MONTHS[x.getMonth()];
}

interface RawPlan {
  title?: unknown;
  why?: unknown;
  how?: unknown;
  due?: unknown;
  replaces?: unknown;
  steps?: unknown;
}

/** A clean plan from AI output, or null (title needed, 2 or more usable steps; at most MAX_STEPS are kept). */
export function planClean(o: unknown, env: TodoEnv): CleanPlan | null {
  const r = o as RawPlan | null;
  if (!r || typeof r.title !== 'string' || !r.title.trim()) return null;
  const steps = (Array.isArray(r.steps) ? (r.steps as { text?: unknown; due?: unknown }[]) : [])
    .filter((x) => x && typeof x.text === 'string' && x.text.trim())
    .slice(0, MAX_STEPS)
    .map((x) => ({
      id: uid(env),
      text: String(x.text).trim().slice(0, 100),
      due: okDate(x.due) ? x.due : '',
      done: false,
    }));
  if (steps.length < 2) return null;
  return {
    title: r.title.trim().slice(0, 60),
    why: String(r.why || '')
      .trim()
      .slice(0, 160),
    how: String(r.how || '')
      .trim()
      .slice(0, 320),
    due: okDate(r.due) ? r.due : '',
    replaces: String(r.replaces || '').trim(),
    steps,
  };
}

/** Old __planAdd: new plan (or change the one named in "replaces"); steps due today or tomorrow go to the to-dos. */
export function planAdd(
  settings: Settings,
  o: unknown,
  env: TodoEnv,
): { settings: Settings; plan: Plan | null; toast: string } {
  // invalid output is never saved: no clean plan means nothing is added, and the user is told why
  const c: CleanPlan | null = planClean(o, env);
  if (!c) return { settings, plan: null, toast: PLAN_NEEDS };
  const rawSteps = (o as RawPlan).steps;
  const trimmed = Array.isArray(rawSteps) && rawSteps.length > MAX_STEPS;
  const list: Plan[] = Array.isArray(settings.plans) ? settings.plans.slice() : [];
  const rep = c.replaces;
  const exI = rep ? list.findIndex((p) => p.title.toLowerCase() === rep.toLowerCase()) : -1;
  let pl: Plan;
  if (exI >= 0) {
    const ex = list[exI];
    const keep: Record<string, PlanStep> = {};
    stepsOf(ex).forEach((st) => {
      keep[st.text.toLowerCase()] = st;
    });
    const steps = c.steps.map((st) => {
      const k = keep[st.text.toLowerCase()];
      return k ? { ...st, id: k.id, done: k.done, todoId: k.todoId } : { ...st };
    });
    pl = { ...ex, steps, title: c.title, why: c.why || ex.why, how: c.how || ex.how, due: c.due || ex.due, doneAt: 0 };
    list[exI] = pl;
  } else {
    // make room by dropping finished plans only (oldest first)
    for (let i = list.length - 1; i >= 0 && list.length >= MAX_PLANS; i--) {
      const x = list[i];
      if (x.doneAt || isFinished(x, settings)) list.splice(i, 1);
    }
    if (list.length >= MAX_PLANS)
      return { settings, plan: null, toast: 'You have ' + MAX_PLANS + ' plans already. Finish or delete one first.' };
    pl = {
      id: uid(env),
      title: c.title,
      why: c.why,
      how: c.how,
      due: c.due,
      steps: c.steps.map((s) => ({ ...s })),
      created: env.now.getTime(),
      doneAt: 0,
    };
    list.unshift(pl);
  }
  let s: Settings = { ...settings, plans: list };
  let n = 0;
  const today = getTodayKey(env.now);
  pl.steps.forEach((st) => {
    if (!st.todoId && !st.done && st.due && dayDiff(today, st.due) <= 1 && dayDiff(today, st.due) >= 0) {
      const r = todoAdd(s, st.text, 'today', '', st.due, env);
      s = r.settings;
      if (r.todo) {
        st.todoId = r.todo.id;
        n++;
      }
    }
  });
  return {
    settings: s,
    plan: pl,
    toast:
      'Plan added' +
      (n ? ' and ' + n + (n === 1 ? ' step' : ' steps') + ' in your to-dos' : '') +
      (trimmed ? '. Only the first ' + MAX_STEPS + ' steps were kept' : ''),
  };
}

/** A plan is finished when it was marked done, or when it has steps and every one is done. A 0-step plan is not. */
function isFinished(p: Plan, settings: Settings): boolean {
  const steps = stepsOf(p);
  return !!p.doneAt || (steps.length > 0 && steps.every((st) => stepDone(st, settings)));
}

/** A step counts as done when it is ticked or its to-do is done (old sd()). */
function stepDone(st: PlanStep | null | undefined, settings: Settings): boolean {
  if (!st) return false;
  if (st.done) return true;
  const t = st.todoId ? (settings.todos || []).filter((x) => x && x.id === st.todoId)[0] : null;
  // OLD-BUG-ish: the old sd() also wrote st.done = true here while building AI context; this pure port does not change data.
  return !!(t && t.done);
}

/** Old __planCtx: active plans for the AI. */
export function planCtx(settings: Settings): string {
  const a = (Array.isArray(settings.plans) ? settings.plans : []).filter((p) => !p.doneAt);
  if (!a.length) return 'PLANS: (none)';
  return (
    'PLANS:\n' +
    a
      .map((p) => {
        const steps = stepsOf(p);
        const d = steps.filter((x) => stepDone(x, settings)).length;
        const next = steps.filter((x) => !stepDone(x, settings))[0];
        return (
          '- "' +
          p.title +
          '" ' +
          d +
          '/' +
          steps.length +
          ' steps done' +
          (p.due ? ', goal date ' + p.due : '') +
          '. Next: ' +
          (next ? next.text : steps.length ? 'all done' : 'no steps yet')
        );
      })
      .join('\n')
  );
}

/** Card title of a plan card (old __propLabelPlan). */
export function propLabelPlan(p: Pick<Proposal, 'plan'>, now: Date): string {
  const n = p.plan ? p.plan.steps.length : 0;
  return (
    'Plan · ' +
    n +
    ' steps' +
    (p.plan && p.plan.due ? ' · by ' + niceDate(p.plan.due, now) : '') +
    (p.plan && p.plan.replaces ? ' · changes "' + p.plan.replaces + '"' : '')
  );
}
