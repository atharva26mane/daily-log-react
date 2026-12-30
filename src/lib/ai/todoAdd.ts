// How a to-do made by the AI is saved. The to-do area owns the to-do list; this is the AI's own,
// pure copy of the old to-do module's `add()` with `ensureDaily()` and `persist()` (old index.html
// ~7572-7615), plus `__todoLabel` and `__todoSummary` (~7766-7770), so chat cards can be applied
// without the screen code. It returns new settings instead of saving.
import type { Settings, Todo } from '../storage/types';
import { getTodayKey, type DayKey } from '../time/day';
import { dayDiff, todoDueFor } from '../nlp/when';

export const TODO_LABEL: Readonly<Record<string, string>> = {
  today: 'Today',
  daily: 'Every day',
  tomorrow: 'Tomorrow',
  week: 'This week',
  '2weeks': 'In 2 weeks',
  month: 'This month',
};
export const todoLabel = (w: string): string =>
  Object.prototype.hasOwnProperty.call(TODO_LABEL, w) ? TODO_LABEL[w] : w;

/** "every day" / "daily" / "roz" in the words makes it a daily to-do. */
/** Only at the start or end of the words (a time may follow), so "buy daily wear" stays a one-off. */
export const DAILY_RE =
  /^\s*(?:every ?day|daily|each day|roz|every morning|every night|every evening)\b[\s,.:)-]*|[\s,.(-]*\b(?:every ?day|daily|each day|roz|every morning|every night|every evening)\b\s*[).!]*(?=\s*(?:(?:at|by)\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?\s*$)/i;
const DONE_KEEP_MS = 14 * 864e5;

export interface TodoEnv {
  now: Date;
  rand?: () => number;
}
const newId = (env: TodoEnv) => env.now.getTime().toString(36) + (env.rand || Math.random)().toString(36).slice(2, 6);
/** "HH:MM" padded to 5 characters, or '' when the time is missing or out of range ("25:61" is rejected). */
const fixTime = (time: unknown): string => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(time || ''));
  if (!m || +m[1] > 23 || +m[2] > 59) return '';
  return String(time).padStart(5, '0');
};

/** Old ensureDaily: yesterday's undone daily copies go away; each pattern gets one copy for today. */
export function ensureDaily(
  todos: readonly Todo[],
  daily: readonly NonNullable<Settings['todoDaily']>[number][],
  env: TodoEnv,
): Todo[] {
  const t = getTodayKey(env.now);
  const a = todos.filter((x) => !(x.daily && !x.done && x.due < t));
  daily.forEach((d) => {
    if (a.some((x) => x.daily === d.id && x.due === t)) return;
    a.unshift({
      id: newId(env),
      text: d.text,
      when: 'today',
      due: t,
      time: d.time || '',
      done: false,
      created: env.now.getTime(),
      daily: d.id,
    });
  });
  return a;
}

/** Old persist(): drop done to-dos finished more than 14 days ago. */
export function persistTodos(todos: readonly Todo[], nowMs: number): Todo[] {
  const cut = nowMs - DONE_KEEP_MS;
  return todos.filter((t) => !(t.done && t.doneAt && t.doneAt < cut));
}

/** Old add(text, when, time, due). Returns the new settings and the to-do (null: nothing added). */
export function todoAdd(
  settings: Settings,
  textIn: unknown,
  whenIn: unknown,
  time: unknown,
  dueIn: unknown,
  env: TodoEnv,
): { settings: Settings; todo: Todo | null } {
  let text = String(textIn || '').trim();
  if (!text) return { settings, todo: null };
  let when = typeof whenIn === 'string' && Object.prototype.hasOwnProperty.call(TODO_LABEL, whenIn) ? whenIn : 'today';
  const items = Array.isArray(settings.todos) ? settings.todos : [];
  const daily = Array.isArray(settings.todoDaily) ? settings.todoDaily : [];
  const today = getTodayKey(env.now);
  if ((when === 'today' || when === 'daily') && DAILY_RE.test(text)) {
    const clean = text
      .replace(DAILY_RE, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (clean.length >= 2) {
      text = clean;
      when = 'daily';
    }
  }
  if (when === 'daily') {
    const dt = { id: 'd' + newId(env), text: text.slice(0, 140), time: fixTime(time) };
    const same = daily.find((x) => x.text.toLowerCase() === dt.text.toLowerCase());
    if (same) {
      // the same daily to-do again: a new time (if one was given) replaces its time, today's copy too
      const newTime = dt.time;
      const changed = !!newTime && newTime !== same.time;
      const nextDaily = changed ? daily.map((x) => (x === same ? { ...x, time: newTime } : x)) : daily;
      const todos = changed ? items.map((x) => (x.daily === same.id ? { ...x, time: newTime } : x)) : items;
      const ex = todos.filter((x) => x.daily === same.id && x.due === today)[0];
      return changed ? { settings: { ...settings, todos, todoDaily: nextDaily }, todo: ex || null } : { settings, todo: ex || null };
    }
    const nextDaily = daily.concat([dt]);
    const todos = persistTodos(ensureDaily(items, nextDaily, env), env.now.getTime());
    const inst = todos.filter((x) => x.daily === dt.id)[0];
    return { settings: { ...settings, todos, todoDaily: nextDaily }, todo: inst || null };
  }
  let due: DayKey;
  if (typeof dueIn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dueIn)) {
    due = dueIn;
    const dn = dayDiff(today, due);
    when = dn <= 0 ? 'today' : dn === 1 ? 'tomorrow' : dn <= 7 ? 'week' : dn <= 14 ? '2weeks' : 'month';
  } else due = todoDueFor(when, env.now);
  const t: Todo = {
    id: newId(env),
    text: text.slice(0, 140),
    when,
    due,
    time: fixTime(time),
    done: false,
    created: env.now.getTime(),
  };
  const todos = persistTodos([t].concat(items), env.now.getTime());
  return { settings: { ...settings, todos }, todo: t };
}

function order(a: Todo, b: Todo): number {
  return (
    (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) ||
    ((a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : 0) ||
    a.created - b.created
  );
}

/** Open to-dos for the AI (old __todoSummary): at most 25. */
export function todoSummary(settings: Settings, now: Date): string {
  const t = getTodayKey(now);
  const o = (Array.isArray(settings.todos) ? settings.todos : [])
    .filter((x) => !x.done)
    .slice()
    .sort(order)
    .slice(0, 25);
  return o.length
    ? o
        .map(
          (x) =>
            '- [' +
            (x.due < t ? 'overdue' : x.due === t ? 'today' : x.when) +
            '] ' +
            x.text +
            (x.time ? ' at ' + x.time : ''),
        )
        .join('\n')
    : '(none)';
}
