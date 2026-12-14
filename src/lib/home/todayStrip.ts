// The Today strip on Home (ask "Simpler screens and More tab", part 3): water as % of the goal, to-dos done of total,
// and last night's sleep. Plain words, no emojis.
import { fmtSleep, sleepHours } from '../insights/trends';
import type { AllData, Settings } from '../storage/types';
import { todoStat, type TodoItem } from '../todos/todos';
import { welcomeRecord } from '../welcome/state';

/** Hours slept last night: the morning sleep answer, else sleep lines logged today; null when none. */
export function sleptLastNight(data: AllData, settings: Settings, key: string): number | null {
  try {
    const r = welcomeRecord(data, settings, key);
    if (r && !r.skipped && r.hours != null && isFinite(r.hours) && r.hours > 0) return r.hours;
  } catch {
    /* no morning answer */
  }
  const h = sleepHours(data, key);
  return isNaN(h) ? null : h;
}

export interface TodayStrip {
  water: string;
  waterSub: string;
  /** 0..1, for the bar */
  waterPct: number;
  todos: string;
  todosSub: string;
  sleep: string;
  sleepSub: string;
  sleepLogged: boolean;
}

export function todayStrip(input: {
  key: string;
  now: Date;
  data: AllData;
  settings: Settings;
  waterMl: number;
  goalMl: number;
}): TodayStrip {
  const goal = Math.max(1, input.goalMl);
  const pct = Math.max(0, input.waterMl) / goal;
  const t = todoStat(((input.settings.todos as TodoItem[] | undefined) || []) as TodoItem[], input.now);
  const sl = sleptLastNight(input.data, input.settings, input.key);
  return {
    water: Math.round(pct * 100) + '%',
    waterSub: 'of water goal',
    waterPct: Math.min(1, pct),
    todos: t.total ? t.done + '/' + t.total : '0',
    todosSub: 'to-dos done',
    sleep: sl == null ? 'Log' : fmtSleep(sl),
    sleepSub: sl == null ? 'last night’s sleep' : 'slept last night',
    sleepLogged: sl != null,
  };
}
