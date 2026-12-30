// The changes the AI may propose as confirm cards. Ported from the old index.html AI v2 part 2
// (~3829-4084 `AI_ACTIONS`, `UI_SET`, `ONOFF`, `uiValue`, `keep`, `findLog/findTodo/findRem`,
// `SIG_LABELS`, `SIG_NAMES`, `WHEN_OK`, `REPEAT_DAYS`, `REPEAT_NAME`; ~4227 `checkActions`;
// ~4245 `aiRunAction`). Every action checks its inputs twice: when the card is made and again on Apply.
// Pure: `plan()` reads a world; `run()` returns a new world and an `undo` that maps a later world back.
import { categoryState, visibleIds } from '../categories/categories';
import { CUSTOM_COLORS, MAX_CUSTOM_CATEGORIES } from '../categories/base';
import { canEdit as canEdit30 } from '../entries/entries';
import { waterTargetOf } from '../storage/store';
import { designFromWords, WORLD_IDS, worldFromWords } from '../settings/look';
import { keptWorld } from '../settings/theme';
import type { AllData, CustomReminder, Entry, Settings, Todo } from '../storage/types';
import { getTodayKey, type DayKey, type HHMM } from '../time/day';
import { clock, hmMin, isHHMM } from '../nlp/clock';
import { todoDueFor } from '../nlp/when';
import { extractWaterMl, parseWaterAmount, waterAsk, waterUnits } from './water';
import { normalizeAction, type RawAction } from './normalize';
import type { ActionArgs, AiEnv, AiWorld, IdRef, Proposal, UiKey, UiPrefs } from './types';

export const NF = 'I could not find that. Ask me again.';
export const SIG_LABELS: Readonly<Record<string, readonly string[]>> = {
  urine: ['Whitish', 'Light', 'Yellow', 'Dark'],
  thirst: ['None', 'A little', 'Very'],
  lips: ['Fine', 'Dry'],
  headache: ['No', 'Yes'],
  tired: ['No', 'Yes'],
  sweat: ['Little', 'Some', 'Heavy'],
};
export const SIG_NAMES: Readonly<Record<string, string>> = {
  urine: 'Urine colour',
  thirst: 'Thirst',
  lips: 'Lips',
  headache: 'Headache',
  tired: 'Tired',
  sweat: 'Sweat / activity',
};
export const WHEN_OK = ['today', 'tomorrow', 'week', '2weeks', 'month'];
export const REPEAT_DAYS: Readonly<Record<string, readonly number[]>> = {
  daily: [],
  weekdays: [1, 2, 3, 4, 5],
  weekends: [0, 6],
};
export const REPEAT_NAME: Readonly<Record<string, string>> = {
  daily: 'every day',
  weekdays: 'weekdays',
  weekends: 'weekends',
};
export const MEAL_DEFAULTS = { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } as const;
/** Most action cards one reply may create; the rest is asked for again. */
export const MAX_ACTION_CARDS = 10;
/** Actions that remove something. "yes" never applies them: each needs its own Apply tap. */
export const DELETE_ACTIONS: readonly string[] = ['log_delete', 'todo_delete', 'reminder_delete'];

/** A card that deletes an entry, a to-do or a reminder (the AI's delete actions). */
export function isDeletion(p: { cat: string; action?: string }): boolean {
  return p.cat === 'action' && DELETE_ACTIONS.includes(p.action || '');
}

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Display settings the AI may change (old UI_SET: name + allowed values). */
export const UI_SET: Readonly<Record<UiKey, { name: string; vals: readonly string[] }>> = {
  theme: { name: 'Theme', vals: WORLD_IDS },
  design: { name: 'Design', vals: ['new', 'previous'] },
  text_size: { name: 'Text size', vals: ['normal', 'large', 'xlarge'] },
  vibration: { name: 'Vibration', vals: ['on', 'off'] },
  copy_button: { name: 'Show Copy button', vals: ['on', 'off'] },
  water_sound: { name: 'Water sound', vals: ['on', 'off'] },
};
const ONOFF: Readonly<Record<string, 'on' | 'off'>> = {
  on: 'on',
  true: 'on',
  yes: 'on',
  show: 'on',
  enable: 'on',
  enabled: 'on',
  off: 'off',
  false: 'off',
  no: 'off',
  hide: 'off',
  disable: 'off',
  disabled: 'off',
};

/** Old uiValue: the AI's value for a display setting, or null. */
export function uiValue(k: UiKey, v: unknown): string | null {
  if (k === 'theme') return worldFromWords(v);
  if (k === 'design') return designFromWords(v);
  let s = String(v == null ? '' : v)
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
  if (k === 'text_size') s = s === 'extralarge' ? 'xlarge' : s === 'big' ? 'large' : s === 'default' ? 'normal' : s;
  else s = has(ONOFF, s) ? ONOFF[s] : s;
  return UI_SET[k].vals.includes(s) ? s : null;
}

export interface RunResult {
  world: AiWorld;
  /** Maps a later world back (old run() returned an undo function). */
  undo: (w: AiWorld) => AiWorld;
}
export interface ActionPlan {
  title: string;
  detail: string;
  times?: HHMM[];
  /** Throws Error('gone') when the target is no longer there. */
  run: (w: AiWorld) => RunResult;
}
export type PlanResult = { err: string } | ActionPlan;
export interface ActionDef {
  needsId?: 'log' | 'todo' | 'rem';
  plan: (a: ActionArgs, w: AiWorld, env: AiEnv) => PlanResult;
}

// ---- helpers (old keep / setStorage / find*) ----
type SKey = keyof Settings & string;
function setKey(s: Settings, key: SKey, val: unknown): Settings {
  const out: Settings = { ...s };
  if (val === undefined) delete out[key];
  else (out as Record<string, unknown>)[key] = val;
  return out;
}
/** Remember some SETTINGS keys exactly as they are now; the returned function puts them back. */
function keep(s: Settings, keys: SKey[]): (t: Settings) => Settings {
  const saved = keys.map((k) => [k, s[k] === undefined ? undefined : JSON.stringify(s[k])] as const);
  return (t) => saved.reduce((acc, [k, v]) => setKey(acc, k, v === undefined ? undefined : JSON.parse(v)), t);
}
const withSettings = (w: AiWorld, settings: Settings): AiWorld => ({ ...w, settings });
const canEditOf = (env: AiEnv) => (k: DayKey) => (env.canEdit ? env.canEdit(k) : canEdit30(k, env.now));

function findLog(ref: IdRef | undefined, data: AllData, env: AiEnv): { list: Entry[]; i: number; e: Entry } | null {
  if (!ref || ref.t !== 'log') return null;
  if (!canEditOf(env)(ref.key)) return null;
  const list = data[ref.key];
  if (!Array.isArray(list)) return null;
  const i = list.findIndex((e) => e.id === ref.id);
  return i < 0 ? null : { list, i, e: list[i] };
}
function findTodo(ref: IdRef | undefined, s: Settings): { list: Todo[]; i: number; t: Todo } | null {
  if (!ref) return null;
  const list = Array.isArray(s.todos) ? s.todos : [];
  const i = list.findIndex((t) => t.id === ref.id);
  return i < 0 ? null : { list, i, t: list[i] };
}
function findRem(ref: IdRef | undefined, s: Settings): { list: CustomReminder[]; i: number; r: CustomReminder } | null {
  if (!ref) return null;
  const list = (s.reminders && s.reminders.custom) || [];
  const i = list.findIndex((r) => r.id === ref.id);
  return i < 0 ? null : { list, i, r: list[i] };
}
function replaceAt<T>(list: readonly T[], i: number, v: T): T[] {
  const next = list.slice();
  next[i] = v;
  return next;
}
function withLogs(w: AiWorld, key: DayKey, list: Entry[] | undefined): AiWorld {
  const data = { ...w.data };
  if (list === undefined) delete data[key];
  else data[key] = list;
  return { ...w, data };
}
function withTodos(w: AiWorld, todos: Todo[]): AiWorld {
  return withSettings(w, { ...w.settings, todos });
}
function withRems(w: AiWorld, custom: CustomReminder[]): AiWorld {
  return withSettings(w, { ...w.settings, reminders: { ...(w.settings.reminders || {}), custom } });
}
const gone = (): never => {
  throw new Error('gone');
};
const dayName = (k: DayKey, now: Date) => (k === getTodayKey(now) ? 'today' : 'yesterday');

// ---- the actions ----
export const AI_ACTIONS: Readonly<Record<string, ActionDef>> = {
  log_edit: {
    needsId: 'log',
    plan(a, w, env) {
      const f = findLog(a.ref, w.data, env);
      if (!f) return { err: NF };
      const hasText = a.text != null && String(a.text).trim() !== '';
      const hasCat = a.category != null && a.category !== '';
      const hasTime = a.time != null && a.time !== '';
      if (!hasText && !hasCat && !hasTime) return { err: 'Nothing to change in that entry.' };
      const ids = visibleIds(categoryState(w.settings));
      if (hasCat && !ids.includes(a.category as string))
        return { err: 'I am not sure which category you mean. Tell me the category name.' };
      if (hasTime && !clock(a.time)) return { err: 'I am not sure about the time. What time should it be?' };
      let text = hasText ? String(a.text).trim() : f.e.text;
      const cat = hasCat ? (a.category as string) : f.e.cat;
      const time = hasTime ? (clock(a.time) as HHMM) : f.e.time;
      if (text.length > 200) return { err: 'That text is too long (200 letters at most).' };
      if (cat === 'water') {
        const wa = parseWaterAmount(text, w.settings);
        if (!wa.ok) return { err: waterAsk(wa.why, wa.ml) };
        if (extractWaterMl(text) !== wa.ml) text = 'water ' + wa.ml + 'ml';
      }
      const d: string[] = [];
      if (text !== f.e.text) d.push('"' + f.e.text + '" → "' + text + '"');
      if (cat !== f.e.cat) d.push('category ' + f.e.cat + ' → ' + cat);
      if (time !== f.e.time) d.push('time ' + f.e.time + ' → ' + time);
      if (!d.length) return { err: 'That entry already looks like that.' };
      const ref = a.ref as IdRef & { t: 'log' };
      return {
        title: 'Change entry (' + dayName(ref.key, env.now) + ')',
        detail: d.join('; '),
        times: hasTime ? [time] : [],
        run(w0) {
          const g = findLog(ref, w0.data, env) || gone();
          const old = { ...g.e };
          const world = withLogs(w0, ref.key, replaceAt(g.list, g.i, { ...g.e, text, cat, time }));
          return {
            world,
            undo: (w1) => {
              const h = findLog(ref, w1.data, env);
              return h ? withLogs(w1, ref.key, replaceAt(h.list, h.i, old)) : w1;
            },
          };
        },
      };
    },
  },
  log_delete: {
    needsId: 'log',
    plan(a, w, env) {
      const f = findLog(a.ref, w.data, env);
      if (!f) return { err: NF };
      const ref = a.ref as IdRef & { t: 'log' };
      return {
        title: 'Delete entry (' + dayName(ref.key, env.now) + ')',
        detail: '[' + f.e.cat + '] ' + f.e.time + ' ' + f.e.text,
        run(w0) {
          const g = findLog(ref, w0.data, env) || gone();
          const e = g.e;
          const i = g.i;
          const key = ref.key;
          const next = g.list.slice();
          next.splice(i, 1);
          const world = withLogs(w0, key, next.length ? next : undefined);
          return {
            world,
            undo: (w1) => {
              const cur = Array.isArray(w1.data[key]) ? w1.data[key].slice() : [];
              cur.splice(Math.min(i, cur.length), 0, e);
              return withLogs(w1, key, cur);
            },
          };
        },
      };
    },
  },
  todo_edit: {
    needsId: 'todo',
    plan(a, w, env) {
      const f = findTodo(a.ref, w.settings);
      if (!f) return { err: NF };
      const hasText = a.text != null && String(a.text).trim() !== '';
      const hasWhen = a.when != null && a.when !== '';
      const hasTime = a.time != null && a.time !== '';
      if (!hasText && !hasWhen && !hasTime) return { err: 'Nothing to change in that to-do.' };
      if (hasWhen && !WHEN_OK.includes(a.when as string))
        return { err: 'I am not sure when you mean. Say today, tomorrow, this week or this month.' };
      const clear = hasTime && /^(none|no|clear|remove)$/i.test(String(a.time).trim());
      if (hasTime && !clear && !clock(a.time)) return { err: 'I am not sure about the time. What time should it be?' };
      const text = hasText ? String(a.text).trim().slice(0, 140) : f.t.text;
      const when = hasWhen ? (a.when as string) : f.t.when;
      const time = hasTime ? (clear ? '' : (clock(a.time) as HHMM)) : f.t.time || '';
      const d: string[] = [];
      if (text !== f.t.text) d.push('"' + f.t.text + '" → "' + text + '"');
      if (when !== f.t.when) d.push('when ' + f.t.when + ' → ' + when);
      if (time !== (f.t.time || '')) d.push('time ' + (f.t.time || 'none') + ' → ' + (time || 'none'));
      if (!d.length) return { err: 'That to-do already looks like that.' };
      const ref = a.ref;
      return {
        title: 'Change to-do',
        detail: d.join('; '),
        times: time && hasTime ? [time] : [],
        run(w0) {
          const g = findTodo(ref, w0.settings) || gone();
          const old = { ...g.t };
          const t: Todo = { ...g.t, text, time };
          if (when !== old.when) {
            t.when = when;
            t.due = todoDueFor(when, env.now);
          }
          return {
            world: withTodos(w0, replaceAt(g.list, g.i, t)),
            undo: (w1) => {
              const h = findTodo(ref, w1.settings);
              return h ? withTodos(w1, replaceAt(h.list, h.i, old)) : w1;
            },
          };
        },
      };
    },
  },
  todo_delete: {
    needsId: 'todo',
    plan(a, w) {
      const f = findTodo(a.ref, w.settings);
      if (!f) return { err: NF };
      const ref = a.ref;
      return {
        title: 'Delete to-do',
        detail: '"' + f.t.text + '"' + (f.t.daily ? ' (it will not come back tomorrow)' : ''),
        run(w0) {
          const g = findTodo(ref, w0.settings) || gone();
          const t = g.t;
          const i = g.i;
          const next = g.list.slice();
          next.splice(i, 1);
          // a daily to-do also loses its pattern, or it is made again
          const pattern = t.daily ? (w0.settings.todoDaily || []).find((x) => x.id === t.daily) : undefined;
          let world = withTodos(w0, next);
          if (pattern)
            world = withSettings(world, {
              ...world.settings,
              todoDaily: (world.settings.todoDaily || []).filter((x) => x.id !== pattern.id),
            });
          return {
            world,
            undo: (w1) => {
              const cur = Array.isArray(w1.settings.todos) ? w1.settings.todos.slice() : [];
              cur.splice(Math.min(i, cur.length), 0, t);
              const back = withTodos(w1, cur);
              const daily = back.settings.todoDaily || [];
              return pattern && !daily.some((x) => x.id === pattern.id)
                ? withSettings(back, { ...back.settings, todoDaily: daily.concat([pattern]) })
                : back;
            },
          };
        },
      };
    },
  },
  reminder_edit: {
    needsId: 'rem',
    plan(a, w) {
      const f = findRem(a.ref, w.settings);
      if (!f) return { err: NF };
      const hasLabel = a.label != null && String(a.label).trim() !== '';
      const hasTime = a.time != null && a.time !== '';
      const hasRep = a.repeat != null && a.repeat !== '';
      const hasOn = typeof a.on === 'boolean';
      if (!hasLabel && !hasTime && !hasRep && !hasOn) return { err: 'Nothing to change in that reminder.' };
      if (hasTime && !clock(a.time)) return { err: 'I am not sure about the time. What time should it be?' };
      if (hasRep && !(typeof a.repeat === 'string' && has(REPEAT_DAYS, a.repeat)))
        return { err: 'I can repeat a reminder every day, on weekdays or on weekends.' };
      const label = hasLabel ? String(a.label).trim().slice(0, 40) : f.r.label;
      const time = hasTime ? (clock(a.time) as HHMM) : f.r.time;
      const days = hasRep ? REPEAT_DAYS[a.repeat as string].slice() : f.r.days || [];
      const on = hasOn ? (a.on as boolean) : f.r.on !== false;
      const d: string[] = [];
      if (label !== f.r.label) d.push('"' + f.r.label + '" → "' + label + '"');
      if (time !== f.r.time) d.push('time ' + f.r.time + ' → ' + time);
      if (hasRep && JSON.stringify(days) !== JSON.stringify(f.r.days || []))
        d.push('repeat → ' + REPEAT_NAME[a.repeat as string]);
      if (on !== (f.r.on !== false)) d.push(on ? 'turn on' : 'turn off');
      // a set clock time ends the meal link, or the reminder would keep following the meal
      const unlink = hasTime && !!f.r.meal;
      if (unlink) d.push('no longer follows ' + f.r.meal!.meal + ', rings at ' + time);
      if (!d.length) return { err: 'That reminder already looks like that.' };
      const ref = a.ref;
      return {
        title: 'Change reminder',
        detail: '"' + f.r.label + '": ' + d.join('; '),
        times: hasTime ? [time] : [],
        run(w0) {
          const g = findRem(ref, w0.settings) || gone();
          const old = { ...g.r };
          const next: CustomReminder = { ...g.r, label, time, days, on };
          if (unlink) delete next.meal;
          return {
            world: withRems(w0, replaceAt(g.list, g.i, next)),
            undo: (w1) => {
              const h = findRem(ref, w1.settings);
              return h ? withRems(w1, replaceAt(h.list, h.i, old)) : w1;
            },
          };
        },
      };
    },
  },
  reminder_delete: {
    needsId: 'rem',
    plan(a, w) {
      const f = findRem(a.ref, w.settings);
      if (!f) return { err: NF };
      const ref = a.ref;
      return {
        title: 'Delete reminder',
        detail: '"' + f.r.label + '" at ' + f.r.time,
        run(w0) {
          const g = findRem(ref, w0.settings) || gone();
          const r = g.r;
          const i = g.i;
          const next = g.list.slice();
          next.splice(i, 1);
          return {
            world: withRems(w0, next),
            undo: (w1) => {
              const cur = ((w1.settings.reminders && w1.settings.reminders.custom) || []).slice();
              cur.splice(Math.min(i, cur.length), 0, r);
              return withRems(w1, cur);
            },
          };
        },
      };
    },
  },
  set_times: {
    plan(a, w) {
      const keys = ['wake', 'bed', 'breakfast', 'lunch', 'dinner'] as const;
      const given = keys.filter((k) => a[k] != null && a[k] !== '');
      if (!given.length) return { err: 'Tell me which time to change (wake, sleep, breakfast, lunch or dinner).' };
      const norm: Record<string, HHMM> = {};
      for (const k of given) {
        const c = clock(a[k], k);
        if (!c)
          return {
            err:
              'I am not sure about the ' +
              (k === 'bed' ? 'sleep' : k) +
              ' time. What time should it be? For example "6:45 am".',
          };
        norm[k] = c;
      }
      const p = w.settings.profile || {};
      const mt = w.settings.mealTimes || {};
      const cur: Record<string, string> = {
        wake: p.wake || '',
        bed: p.bed || '',
        breakfast: mt.breakfast || MEAL_DEFAULTS.breakfast,
        lunch: mt.lunch || MEAL_DEFAULTS.lunch,
        dinner: mt.dinner || MEAL_DEFAULTS.dinner,
      };
      const nx: Record<string, string> = { ...cur };
      given.forEach((k) => {
        nx[k] = norm[k];
      });
      if (!isHHMM(nx.wake) || !isHHMM(nx.bed))
        return { err: 'I need both a wake-up time and a sleep time. Tell me the other one too.' };
      if (nx.wake === nx.bed) return { err: 'Wake up and sleep cannot be the same time.' };
      const wk = hmMin(nx.wake);
      const ms = (['breakfast', 'lunch', 'dinner'] as const).map((k) => {
        const t = hmMin(nx[k]);
        return t < wk ? t + 1440 : t;
      });
      if (!(ms[0] < ms[1] && ms[1] < ms[2]))
        return { err: 'Meals should be in order: breakfast, then lunch, then dinner (after you wake up).' };
      const d = given
        .filter((k) => nx[k] !== cur[k])
        .map((k) => (k === 'bed' ? 'sleep' : k) + ' ' + (cur[k] || 'not set') + ' → ' + nx[k]);
      if (!d.length) return { err: 'Those times are already set.' };
      return {
        title: 'Change times',
        detail: d.join('; '),
        times: given.map((k) => nx[k]),
        run(w0) {
          const back = keep(w0.settings, ['profile', 'mealTimes']);
          const s = {
            ...w0.settings,
            profile: { ...w0.settings.profile, wake: nx.wake, bed: nx.bed },
            mealTimes: { breakfast: nx.breakfast, lunch: nx.lunch, dinner: nx.dinner },
          };
          return { world: withSettings(w0, s), undo: (w1) => withSettings(w1, back(w1.settings)) };
        },
      };
    },
  },
  set_water_goal: {
    plan(a, w) {
      const v = Number(a.ml);
      const target = waterTargetOf(w.settings);
      if (!Number.isFinite(v) || Math.round(v) !== v)
        return { err: 'I need the goal as a number of ml, from 500 to 6000.' };
      if (v > 6000) return { err: v + ' ml is too high. The goal can be 500 to 6000 ml.' };
      if (v < 500) return { err: v + ' ml is too low. The goal can be 500 to 6000 ml.' };
      if (v === target) return { err: 'The goal is already ' + v + ' ml.' };
      return {
        title: 'Change water goal',
        detail: target + ' ml → ' + v + ' ml',
        run(w0) {
          const old = waterTargetOf(w0.settings);
          // OLD-BUG: undo writes the clamped old goal into SETTINGS.waterTarget even when it was not set before.
          return {
            world: withSettings(w0, { ...w0.settings, waterTarget: v }),
            undo: (w1) => withSettings(w1, { ...w1.settings, waterTarget: old }),
          };
        },
      };
    },
  },
  water_plan: {
    plan(a, w) {
      const on = a.on === true || a.on === 'true' ? true : a.on === false || a.on === 'false' ? false : null;
      if (on === null) return { err: 'Do you want the dynamic water plan on or off?' };
      const sw = !w.settings.wp2 || w.settings.wp2.on !== false;
      if (on === sw) return { err: 'The dynamic water plan is already ' + (on ? 'on' : 'off') + '.' };
      const p = w.settings.profile || {};
      if (on && !(isHHMM(p.wake) && isHHMM(p.bed) && p.wake !== p.bed))
        return { err: 'Set your wake-up and sleep times first, then I can turn the plan on.' };
      return {
        title: 'Dynamic water plan',
        detail: (sw ? 'on' : 'off') + ' → ' + (on ? 'on' : 'off'),
        run(w0) {
          const back = keep(w0.settings, ['wp2']);
          const cur = w0.settings.wp2 && typeof w0.settings.wp2 === 'object' ? w0.settings.wp2 : {};
          return {
            world: withSettings(w0, { ...w0.settings, wp2: { ...cur, on } }),
            undo: (w1) => withSettings(w1, back(w1.settings)),
          };
        },
      };
    },
  },
  signal_save: {
    plan(a, _w, env) {
      const kind = String(a.kind);
      const labels = has(SIG_LABELS, kind) ? SIG_LABELS[kind] : null;
      if (!labels)
        return { err: 'I can save these body signals: thirst, urine colour, lips, headache, tired and sweat.' };
      const lv = Number(a.level);
      if (!Number.isInteger(lv) || lv < 0 || lv >= labels.length)
        return {
          err:
            'I am not sure how strong that is. For ' +
            SIG_NAMES[kind].toLowerCase() +
            ' I can use: ' +
            labels.join(', ') +
            '.',
        };
      const setSignal = env.setSignal;
      if (!setSignal) return { err: 'Body signals are not available right now.' };
      return {
        title: 'Save body signal',
        detail: SIG_NAMES[kind] + ': ' + labels[lv],
        run(w0) {
          const back = keep(w0.settings, ['wp2']);
          return {
            world: withSettings(w0, setSignal(w0.settings, kind, lv, env.now.getTime())),
            undo: (w1) => withSettings(w1, back(w1.settings)),
          };
        },
      };
    },
  },
  setting_set: {
    plan(a, w) {
      const k = String(a.key || '').trim();
      if (has(UI_SET, k)) {
        const uk = k as UiKey;
        const v = uiValue(uk, a.value);
        if (v === null) return { err: UI_SET[uk].name + ' can be: ' + UI_SET[uk].vals.join(', ') + '.' };
        const cur = w.ui[uk];
        if (cur === v) return { err: UI_SET[uk].name + ' is already ' + v + '.' };
        const setUi = (x: AiWorld, val: string): AiWorld => ({ ...x, ui: { ...x.ui, [uk]: val } as UiPrefs });
        return {
          title: UI_SET[uk].name,
          detail:
            cur +
            ' → ' +
            v +
            // the previous design has no Ocean or Monsoon: say so, the choice is kept
            (uk === 'theme' && w.ui.design === 'previous' && keptWorld(v)
              ? ' (shows when you use the new design)'
              : ''),
          run: (w0) => ({ world: setUi(w0, v), undo: (w1) => setUi(w1, cur) }),
        };
      }
      if (k === 'your_name') {
        const v = String(a.value == null ? '' : a.value).trim();
        if (!v || v.length > 24) return { err: 'Your name must be 1 to 24 letters.' };
        if (v === w.settings.name) return { err: 'That is already your name.' };
        return {
          title: 'Your name',
          detail: (w.settings.name || 'not set') + ' → ' + v,
          run(w0) {
            const old = w0.settings.name;
            return {
              world: withSettings(w0, setKey(w0.settings, 'name', v)),
              undo: (w1) => withSettings(w1, setKey(w1.settings, 'name', old)),
            };
          },
        };
      }
      if (k === 'bottle_size') {
        const v = Number(a.value);
        if (!Number.isInteger(v) || v < 100 || v > 5000)
          return { err: 'The bottle size must be a whole number between 100 and 5000 ml.' };
        if (w.settings.bottleOpen) return { err: 'A bottle is open right now. Tap Finished or drop it first.' };
        const cur = waterUnits(w.settings).bottle;
        if (cur === v) return { err: 'Your bottle is already ' + v + ' ml.' };
        return {
          title: 'My water bottle',
          detail: (cur ? cur + ' ml' : 'not set') + ' → ' + v + ' ml',
          run(w0) {
            const back = keep(w0.settings, ['bottle']);
            return {
              world: withSettings(w0, { ...w0.settings, bottle: { size: v } }),
              undo: (w1) => withSettings(w1, back(w1.settings)),
            };
          },
        };
      }
      const wm = /^water_size_(glass|cup|katori)$/.exec(k);
      if (wm) {
        const v = Number(a.value);
        const n = wm[1] as 'glass' | 'cup' | 'katori';
        if (!Number.isInteger(v) || v < 10 || v > 2000)
          return { err: 'A ' + n + ' must be a whole number between 10 and 2000 ml.' };
        const cur = waterUnits(w.settings)[n];
        if (cur === v) return { err: 'Your ' + n + ' is already ' + v + ' ml.' };
        return {
          title: 'Water size: ' + n,
          detail: cur + ' ml → ' + v + ' ml',
          run(w0) {
            const back = keep(w0.settings, ['waterSizes']);
            const u = waterUnits(w0.settings);
            const sizes = { glass: u.glass, cup: u.cup, katori: u.katori, [n]: v };
            return {
              world: withSettings(w0, { ...w0.settings, waterSizes: sizes }),
              undo: (w1) => withSettings(w1, back(w1.settings)),
            };
          },
        };
      }
      return { err: 'I cannot change that from chat. Use Settings for it.' };
    },
  },
  category_rename: {
    plan(a, w) {
      const cats = categoryState(w.settings).categories;
      const c = cats.find((x) => x.id === a.id);
      if (!c) return { err: 'I am not sure which category you mean.' };
      const name = String(a.name == null ? '' : a.name).trim();
      if (!name || name.length > 24) return { err: 'A category name must be 1 to 24 letters.' };
      if (cats.some((x) => x.id !== c.id && x.name.toLowerCase() === name.toLowerCase()))
        return { err: 'A category called "' + name + '" already exists.' };
      if (name === c.name) return { err: 'It is already called that.' };
      return {
        title: 'Rename category',
        detail: c.name + ' → ' + name,
        run(w0) {
          const back = keep(w0.settings, ['catNames']);
          return {
            world: withSettings(w0, { ...w0.settings, catNames: { ...w0.settings.catNames, [c.id]: name } }),
            undo: (w1) => withSettings(w1, back(w1.settings)),
          };
        },
      };
    },
  },
  category_hide: {
    plan(a, w) {
      const c = categoryState(w.settings).categories.find((x) => x.id === a.id);
      if (!c) return { err: 'I am not sure which category you mean.' };
      if (c.id === 'water') return { err: 'Water is always on and cannot be hidden.' };
      if (typeof a.hide !== 'boolean') return { err: 'Do you want to hide it or show it?' };
      if (!!c.hidden === a.hide) return { err: c.name + ' is already ' + (a.hide ? 'hidden' : 'shown') + '.' };
      const hide = a.hide;
      return {
        title: hide ? 'Hide category' : 'Show category',
        detail: c.name,
        run(w0) {
          const back = keep(w0.settings, ['catHidden']);
          const h = (w0.settings.catHidden || []).filter((x) => x !== c.id);
          if (hide) h.push(c.id);
          return {
            world: withSettings(w0, { ...w0.settings, catHidden: h }),
            undo: (w1) => withSettings(w1, back(w1.settings)),
          };
        },
      };
    },
  },
  category_add: {
    plan(a, w, env) {
      const name = String(a.name == null ? '' : a.name).trim();
      if (!name || name.length > 24) return { err: 'A category name must be 1 to 24 letters.' };
      if (categoryState(w.settings).categories.some((x) => x.name.toLowerCase() === name.toLowerCase()))
        return { err: 'A category called "' + name + '" already exists.' };
      if ((w.settings.catCustom || []).length >= MAX_CUSTOM_CATEGORIES)
        return { err: 'You already have 12 of your own categories.' };
      let kws = Array.isArray(a.keywords)
        ? a.keywords
            .map((x) => String(x).trim().toLowerCase())
            .filter((x) => x.length >= 2 && x.length <= 20)
            .slice(0, 8)
        : [];
      if (!kws.length) kws = [name.toLowerCase()];
      const rand = env.rand || Math.random;
      return {
        title: 'New category',
        detail: name + ' (words: ' + kws.join(', ') + ')',
        run(w0) {
          const id =
            'c_' +
            name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '')
              .slice(0, 10) +
            Math.floor(rand() * 900 + 100);
          const back = keep(w0.settings, ['catCustom']);
          const old = (w0.settings.catCustom || []).slice();
          const catCustom = old.concat([
            { id, name, color: CUSTOM_COLORS[old.length % CUSTOM_COLORS.length], keywords: kws },
          ]);
          return {
            world: withSettings(w0, { ...w0.settings, catCustom }),
            undo: (w1) => withSettings(w1, back(w1.settings)),
          };
        },
      };
    },
  },
};

export const AI_ACTION_NAMES = Object.keys(AI_ACTIONS);

export function actionDef(name: string | undefined): ActionDef | null {
  return name && has(AI_ACTIONS, name) ? AI_ACTIONS[name] : null;
}

/** An action card (old checkActions card shape). */
export function actionCard(name: string, args: ActionArgs, plan: ActionPlan): Proposal {
  return {
    cat: 'action',
    action: name,
    args,
    title: plan.title,
    text: plan.detail,
    time: '',
    day: 'today',
    status: 'pending',
  };
}

export interface CheckedActions {
  cards: Proposal[];
  timeCards: { time: HHMM }[];
  refused: string[];
  debug?: string;
}

/** Turn the AI's "actions" into cards, refusing anything not allowed. `idMap` comes from buildSiteState. */
export function checkActions(
  list: unknown,
  idMap: Readonly<Record<string, IdRef>>,
  w: AiWorld,
  env: AiEnv,
): CheckedActions {
  const res: CheckedActions = { cards: [], timeCards: [], refused: [] };
  (Array.isArray(list) ? (list as RawAction[]) : []).forEach((a) => {
    if (res.cards.length >= MAX_ACTION_CARDS) {
      const capMsg = 'I can make up to ' + MAX_ACTION_CARDS + ' changes in one reply. Ask me for the rest next.';
      if (!res.refused.includes(capMsg)) res.refused.push(capMsg);
      return;
    }
    const n = normalizeAction(a);
    const name = n.name;
    const args = n.args;
    const def = actionDef(name);
    if (!def) {
      res.refused.push('I cannot do that from chat.');
      res.debug = (res.debug || '') + ' unknown action "' + String(a && a.name).slice(0, 40) + '"';
      return;
    }
    if (def.needsId) {
      const idKey = String(args.id || '');
      const ref = has(idMap, idKey) ? idMap[idKey] : undefined;
      if (!ref || ref.t !== def.needsId) {
        res.refused.push(NF);
        return;
      }
      args.ref = ref;
    }
    const r = def.plan(args, w, env);
    if ('err' in r) {
      res.refused.push(r.err);
      return;
    }
    res.cards.push(actionCard(name, args, r));
    (r.times || []).forEach((t) => res.timeCards.push({ time: t }));
  });
  return res;
}

export type RunOutcome = { ok: true; world: AiWorld; undo: (w: AiWorld) => AiWorld } | { ok: false; toast: string };

/** Apply: check again, then run (old aiRunAction without the UI). The caller sets the card status. */
export function runAction(p: Proposal, w: AiWorld, env: AiEnv): RunOutcome {
  const def = actionDef(p.action);
  const r: PlanResult = def ? def.plan(p.args || {}, w, env) : { err: 'I cannot do that from chat.' };
  if ('err' in r) return { ok: false, toast: r.err };
  try {
    const out = r.run(w);
    return { ok: true, world: out.world, undo: out.undo };
  } catch {
    return { ok: false, toast: 'That changed in the meantime. Ask me again.' };
  }
}
