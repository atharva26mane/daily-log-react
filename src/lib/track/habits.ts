// Custom habits (Part B #4): a name, an icon from the kit set and the days it is for; ticked once a day, with a
// streak per habit (gentle: one freeze a week). Kept in the synced settings as `habits` and `habitLog`
// (day -> ids ticked that day). The 4 AM day decides which day a tick belongs to.
import type { IconName } from '../../components/kit/icons-data';
import type { Settings } from '../storage/types';
import { keyToDate, type DayKey } from '../time/day';
import { freezeStreak, type FreezeStreak } from './freeze';

export interface Habit {
  id: string;
  name: string;
  icon: IconName;
  /** weekdays (0 = Sunday); empty = every day */
  days: number[];
  /** the day it was made: the streak never reaches before it */
  created: DayKey;
}

/** The icons a habit can have (all from the kit set). */
export const HABIT_ICONS: readonly IconName[] = [
  'walk',
  'barbell',
  'book',
  'moon',
  'sun',
  'leaf',
  'heart',
  'drop',
  'food',
  'pill',
  'note',
  'star',
];
export const HABIT_MAX = 12;

export function habits(s: Settings): Habit[] {
  const a = Array.isArray(s.habits) ? (s.habits as Habit[]) : [];
  return a.filter((h) => h && typeof h.id === 'string' && typeof h.name === 'string');
}
function habitLog(s: Settings): Record<DayKey, string[]> {
  return s.habitLog && typeof s.habitLog === 'object' ? (s.habitLog as Record<DayKey, string[]>) : {};
}

export function habitCheck(name: string, list: readonly Habit[], id?: string): string {
  const n = name.trim();
  if (!n) return 'Give it a name.';
  if (n.length > 30) return 'Keep the name under 30 letters.';
  if (list.some((h) => h.id !== id && h.name.trim().toLowerCase() === n.toLowerCase()))
    return 'You have this one already.';
  if (!id && list.length >= HABIT_MAX) return 'Up to ' + HABIT_MAX + ' habits.';
  return '';
}

export function habitDue(h: Habit, k: DayKey): boolean {
  return !h.days || !h.days.length || h.days.indexOf(keyToDate(k).getDay()) >= 0;
}
export function habitDone(s: Settings, id: string, k: DayKey): boolean {
  const d = habitLog(s)[k];
  return Array.isArray(d) && d.indexOf(id) >= 0;
}

export function habitToggle(s: Settings, id: string, k: DayKey): Settings {
  const log = { ...habitLog(s) };
  const d = Array.isArray(log[k]) ? log[k] : [];
  const next = d.indexOf(id) >= 0 ? d.filter((x) => x !== id) : d.concat(id);
  if (next.length) log[k] = next;
  else delete log[k];
  return { ...s, habitLog: log };
}

export function habitStreak(s: Settings, h: Habit, today: DayKey): FreezeStreak {
  return freezeStreak(
    (k) => habitDue(h, k),
    (k) => habitDone(s, h.id, k),
    today,
    h.created || today,
  );
}

export function habitSave(s: Settings, h: Habit): Settings {
  const list = habits(s);
  const i = list.findIndex((x) => x.id === h.id);
  return { ...s, habits: i < 0 ? list.concat(h) : list.map((x) => (x.id === h.id ? h : x)) };
}
/** Remove a habit and its ticks. */
export function habitRemove(s: Settings, id: string): Settings {
  const log: Record<DayKey, string[]> = {};
  Object.entries(habitLog(s)).forEach(([k, ids]) => {
    const n = (ids || []).filter((x) => x !== id);
    if (n.length) log[k] = n;
  });
  return { ...s, habits: habits(s).filter((h) => h.id !== id), habitLog: log };
}

/** Habits due that day, with done or not, for the day's card and History. */
export function habitsOn(s: Settings, k: DayKey): { h: Habit; done: boolean }[] {
  return habits(s)
    .filter((h) => habitDue(h, k) && (!h.created || h.created <= k))
    .map((h) => ({ h, done: habitDone(s, h.id, k) }));
}
