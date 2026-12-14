// "Share today" picture (ask "Simpler screens and More tab", part 7): the words and numbers on the 1080 x 1350 card.
// Drawing it is UI (src/features/share/drawToday.ts). Plain words, no emojis.
import { fmtSleep, sleepHours } from '../insights/trends';
import { journey } from '../settings/shareCard';
import type { AllData, Settings } from '../storage/types';
import { todoStat, type TodoItem } from '../todos/todos';
import { keyToDate } from '../time/day';
import { welcomeRecord } from '../welcome/state';

export const TODAY_W = 1080;
export const TODAY_H = 1350;
export const APP_NAME = 'Daily Log';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "1,850" */
export function groupMl(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Hours slept last night: the morning sleep answer, else sleep lines logged today; null when none. */
export function lastNightSleep(data: AllData, settings: Settings, key: string): number | null {
  const r = welcomeRecord(data, settings, key);
  if (r && !r.skipped && r.hours != null && isFinite(r.hours) && r.hours > 0) return r.hours;
  const h = sleepHours(data, key);
  return isNaN(h) ? null : h;
}

export interface TodayCard {
  weekday: string;
  date: string;
  /** "Atharva's day" or "My day" */
  who: string;
  waterMl: number;
  goalMl: number;
  /** 0..1 */
  pct: number;
  water: string;
  goal: string;
  todos: string;
  todosSub: string;
  sleep: string;
  sleepSub: string;
  streak: string;
  streakSub: string;
  app: string;
}

export function todayCard(input: {
  key: string;
  now: Date;
  data: AllData;
  settings: Settings;
  waterMl: number;
  goalMl: number;
}): TodayCard {
  const { key, now, data, settings } = input;
  const d = keyToDate(key);
  const name = (settings.name || '').trim().split(/\s+/)[0] || '';
  const goal = Math.max(1, input.goalMl);
  const ml = Math.max(0, input.waterMl);
  const t = todoStat(((settings as { todos?: TodoItem[] }).todos || []) as TodoItem[], now);
  const sl = lastNightSleep(data, settings, key);
  const st = journey(data, key).streak;
  return {
    weekday: DAYS[d.getDay()],
    date: d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(),
    who: name ? name + "'s day" : 'My day',
    waterMl: ml,
    goalMl: goal,
    pct: Math.max(0, Math.min(1, ml / goal)),
    water: groupMl(ml) + ' ml',
    goal: 'of ' + groupMl(goal) + ' ml',
    todos: t.total ? t.done + ' of ' + t.total : 'None',
    todosSub: 'to-dos done',
    sleep: sl == null ? 'Not logged' : fmtSleep(sl),
    sleepSub: 'sleep last night',
    streak: String(st),
    streakSub: st === 1 ? 'day in a row' : 'days in a row',
    app: APP_NAME,
  };
}

/** daily-log-today-2026-12-12.png (the only names the phone side accepts). */
export function todayFileName(key: string): string {
  return 'daily-log-today-' + key + '.png';
}
