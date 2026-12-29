import { getTodayKey, keyToDate, shiftDateKey, type DayKey } from '../../lib/time/day';

/** "Today", "Yesterday", else "Thu, 12 Dec". */
export function dayLabel(key: DayKey, now: Date = new Date()): string {
  const today = getTodayKey(now);
  if (key === today) return 'Today';
  if (key === shiftDateKey(today, -1)) return 'Yesterday';
  return keyToDate(key).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}
