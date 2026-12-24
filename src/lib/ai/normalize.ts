// Tidy the AI's action names and arguments (never widens what is allowed). Ported 1:1 from the old
// index.html (~4128-4162): `ACTION_ALIAS`, `TIME_FIELDS`, `first`, `normalizeAction`.
import { designFromWords, worldFromWords } from '../settings/look';
import type { ActionArgs } from './types';

export const ACTION_ALIAS: Readonly<Record<string, readonly [string, string]>> = {
  set_wake_time: ['set_times', 'wake'],
  change_wake_time: ['set_times', 'wake'],
  update_wake_time: ['set_times', 'wake'],
  set_wake: ['set_times', 'wake'],
  wake_time: ['set_times', 'wake'],
  set_wake_up_time: ['set_times', 'wake'],
  set_sleep_time: ['set_times', 'bed'],
  change_sleep_time: ['set_times', 'bed'],
  update_sleep_time: ['set_times', 'bed'],
  set_bed_time: ['set_times', 'bed'],
  set_bedtime: ['set_times', 'bed'],
  change_bedtime: ['set_times', 'bed'],
  set_breakfast_time: ['set_times', 'breakfast'],
  set_lunch_time: ['set_times', 'lunch'],
  set_dinner_time: ['set_times', 'dinner'],
  set_meal_times: ['set_times', ''],
  set_meal_time: ['set_times', ''],
  change_times: ['set_times', ''],
  update_times: ['set_times', ''],
  set_time: ['set_times', ''],
  change_time: ['set_times', ''],
  set_water_target: ['set_water_goal', 'ml'],
  change_water_goal: ['set_water_goal', 'ml'],
  update_water_goal: ['set_water_goal', 'ml'],
  set_goal: ['set_water_goal', 'ml'],
  toggle_water_plan: ['water_plan', 'on'],
  set_water_plan: ['water_plan', 'on'],
  set_dynamic_water_plan: ['water_plan', 'on'],
  edit_log: ['log_edit', ''],
  update_log: ['log_edit', ''],
  edit_entry: ['log_edit', ''],
  delete_log: ['log_delete', ''],
  remove_log: ['log_delete', ''],
  delete_entry: ['log_delete', ''],
  remove_entry: ['log_delete', ''],
  edit_todo: ['todo_edit', ''],
  update_todo: ['todo_edit', ''],
  delete_todo: ['todo_delete', ''],
  remove_todo: ['todo_delete', ''],
  edit_reminder: ['reminder_edit', ''],
  update_reminder: ['reminder_edit', ''],
  delete_reminder: ['reminder_delete', ''],
  remove_reminder: ['reminder_delete', ''],
  update_setting: ['setting_set', ''],
  change_setting: ['setting_set', ''],
  set_setting: ['setting_set', ''],
};

export const TIME_FIELDS: Readonly<Record<string, string>> = {
  wake: 'wake',
  wake_time: 'wake',
  waketime: 'wake',
  wake_up: 'wake',
  wakeup: 'wake',
  wake_up_time: 'wake',
  sleep: 'bed',
  sleep_time: 'bed',
  sleeptime: 'bed',
  bed: 'bed',
  bedtime: 'bed',
  bed_time: 'bed',
  go_to_sleep: 'bed',
  breakfast: 'breakfast',
  breakfast_time: 'breakfast',
  lunch: 'lunch',
  lunch_time: 'lunch',
  dinner: 'dinner',
  dinner_time: 'dinner',
};

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const first = (...v: unknown[]): unknown => v.find((x) => x !== undefined && x !== null && x !== '');

export interface RawAction {
  name?: unknown;
  args?: unknown;
}

export function normalizeAction(a: RawAction | null | undefined): { name: string; args: ActionArgs } {
  let name = String((a && a.name) || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  let args: ActionArgs = { ...(a && a.args && typeof a.args === 'object' ? (a.args as ActionArgs) : {}) };
  const al = has(ACTION_ALIAS, name) ? ACTION_ALIAS[name] : undefined;
  if (al) {
    name = al[0];
    if (al[1] && args[al[1]] === undefined)
      args[al[1]] = first(args.value, args.time, args.to, args.new_value, args.state);
  }
  if (name === 'setting_set') {
    const key = String(args.key == null ? first(args.name, args.setting) || '' : args.key)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');
    const val = first(args.value, args.val, args.to, args.time);
    // "theme: classic" and "look: old" both mean the design switch; "world: ocean" is the theme
    const design = /^(app_)?(design|look|style)$/.test(key) || (key === 'theme' && designFromWords(val) !== null);
    if (design || key === 'world') {
      args.key = design ? (worldFromWords(val) ? 'theme' : 'design') : 'theme';
      args.value = val;
    } else if (has(TIME_FIELDS, key)) {
      name = 'set_times';
      args = { [TIME_FIELDS[key]]: val };
    } else if (key === 'water_goal' || key === 'daily_water_goal') {
      name = 'set_water_goal';
      args = { ml: val };
    } else if (key === 'water_plan' || key === 'dynamic_water_plan') {
      name = 'water_plan';
      args = { on: val };
    } else {
      args.key = key;
      args.value = val;
    }
  }
  if (name === 'set_times')
    Object.keys(args).forEach((k) => {
      const f = has(TIME_FIELDS, k) ? TIME_FIELDS[k] : undefined;
      if (f && f !== k && args[f] === undefined) args[f] = args[k];
    });
  if (name === 'set_water_goal' && args.ml === undefined)
    args.ml = first(args.goal, args.value, args.amount, args.target);
  if (name === 'water_plan') {
    const v = first(args.on, args.enabled, args.value, args.state);
    args.on =
      v === true || /^(on|true|yes|enable|enabled)$/i.test(String(v))
        ? true
        : v === false || /^(off|false|no|disable|disabled)$/i.test(String(v))
          ? false
          : v;
  }
  if (name === 'signal_save') {
    if (args.kind === undefined) args.kind = first(args.signal, args.name);
    if (args.level === undefined) args.level = first(args.value, args.state);
  }
  return { name, args };
}
