// The AI screen's morning brief, follow-up chips and "usual around now" list. All worked out on the phone,
// no AI call, nothing saved. Days are 4 AM app days. The second argument defaults to the live store.
//   morningBrief(now) -> { water, sleep, todos, reminders }   lines ready to show
//   followUps(now)    -> [{ label, text }]                    chips; `text` is what gets sent to chat
//   usualNow(now)     -> [{ text, days }]                     food often logged around this time
import { sleepHours, fmtSleep } from '../insights/trends';
import { store, waterTargetOf } from '../storage/store';
import type { AllData, Settings } from '../storage/types';
import { getTodayKey, keyToDate, shiftDateKey, timeToSortMinutes } from '../time/day';
import { todoOrder } from '../todos/todos';
import { waterTotalOf, dayEntries } from '../water/amount';
import { sleepEntry } from '../welcome/state';
import { mealFor, t12h } from './meals';
import { normMed } from './reminders';

export interface BriefSource {
  data: AllData;
  settings: Settings;
}

export interface MorningBrief {
  /** Yesterday's water against the goal. */
  water: { ml: number; goal: number; line: string };
  /** Last night's sleep, or null when none was logged. */
  sleep: { hours: number; line: string } | null;
  /** Open to-dos due today or earlier. `time` is "3:00 pm" or "". */
  todos: { id: string; text: string; time: string }[];
  /** Reminders that are on today, in day order. */
  reminders: { id: string; label: string; time: string }[];
}

export interface FollowUp {
  label: string;
  text: string;
}

export interface UsualFood {
  text: string;
  /** on how many of the last 30 days */
  days: number;
}

const openTodos = (s: Settings, today: string) =>
  (Array.isArray(s.todos) ? s.todos : [])
    // yesterday's copy of an every-day to-do is not "unfinished": a fresh one replaces it
    .filter((t) => t && !t.done && t.due && t.due <= today && !(t.daily && t.due < today))
    .sort(todoOrder);

function sleepOfDay(data: AllData, key: string): number {
  const welcome = sleepEntry(data, key)?.sleep as { hours?: number | null } | undefined;
  return welcome?.hours || sleepHours(data, key);
}

export function morningBrief(now: Date, src: BriefSource = store): MorningBrief {
  const { data, settings } = src;
  const today = getTodayKey(now);
  const ml = waterTotalOf(data, shiftDateKey(today, -1), store.settings);
  const goal = waterTargetOf(settings);
  const hours = sleepOfDay(data, today);
  const dow = keyToDate(today).getDay();
  return {
    water: {
      ml,
      goal,
      line: !ml
        ? 'No water logged yesterday.'
        : ml >= goal
          ? `Yesterday you reached your water goal: ${ml} of ${goal} ml. Nice.`
          : `Yesterday's water: ${ml} of ${goal} ml.`,
    },
    sleep: hours > 0 ? { hours, line: `You slept ${fmtSleep(hours)}.` } : null,
    todos: openTodos(settings, today).map((t) => ({ id: t.id, text: t.text, time: t12h(t.time) })),
    reminders: (settings.reminders?.custom || [])
      .filter((r) => r && r.on !== false && (!r.days?.length || r.days.includes(dow)))
      .sort((a, b) => timeToSortMinutes(a.time) - timeToSortMinutes(b.time))
      .map((r) => ({ id: r.id, label: r.label || 'Reminder', time: t12h(r.time) })),
  };
}

const NOT_TAKEN = /not taken|skipped|missed|forgot/i;

/** A medicine taken on 3 of the 7 days before today, past its usual time and not logged today. */
function missingMedicine(data: AllData, now: Date): string | null {
  const today = getTodayKey(now);
  // a "skipped" line today also counts as answered
  const answered = new Set(
    dayEntries(data, today)
      .filter((e) => e.cat === 'medicines')
      .map((e) => normMed(e.text.replace(NOT_TAKEN, ''))),
  );
  const seen = new Map<string, { raw: string; days: Set<string>; mins: number[] }>();
  for (let i = 1; i <= 7; i++) {
    const key = shiftDateKey(today, -i);
    for (const e of dayEntries(data, key)) {
      if (e.cat !== 'medicines' || NOT_TAKEN.test(e.text)) continue;
      const n = normMed(e.text);
      if (n.length < 3) continue;
      const m = seen.get(n) || { raw: e.text.trim(), days: new Set<string>(), mins: [] };
      m.days.add(key);
      m.mins.push(timeToSortMinutes(e.time));
      seen.set(n, m);
    }
  }
  const nowMin = timeToSortMinutes(`${now.getHours()}:${now.getMinutes()}`);
  for (const [n, m] of seen) {
    const usual = m.mins.sort((a, b) => a - b)[Math.floor(m.mins.length / 2)];
    if (m.days.size >= 3 && usual <= nowMin && ![...answered].some((a) => a.includes(n))) return m.raw;
  }
  return null;
}

const short = (s: string) => (s.length > 24 ? s.slice(0, 23).trimEnd() + '…' : s);

export function followUps(now: Date, src: BriefSource = store): FollowUp[] {
  const { data, settings } = src;
  const today = getTodayKey(now);
  const out: FollowUp[] = [];
  const med = missingMedicine(data, now);
  if (med) out.push({ label: `${short(med)} not ticked yet`, text: `I took ${med}` });
  const open = openTodos(settings, today).length;
  if (open) out.push({ label: open === 1 ? '1 to-do open' : `${open} to-dos open`, text: 'What is left on my to-do list?' });
  // only when yesterday has food logged: a day without any is not a missing dinner
  const food = dayEntries(data, shiftDateKey(today, -1)).filter((e) => e.cat === 'food');
  const hadDinner = food.some((e) => (e.meal || mealFor(e.text, e.time, settings)) === 'dinner');
  if (food.length && !hadDinner) out.push({ label: 'Add dinner from yesterday?', text: "I want to add yesterday's dinner" });
  return out;
}

export function usualNow(now: Date, src: BriefSource = store, max = 3): UsualFood[] {
  const today = getTodayKey(now);
  const nowMin = timeToSortMinutes(`${now.getHours()}:${now.getMinutes()}`);
  const seen = new Map<string, { text: string; days: Set<string> }>();
  for (let i = 1; i <= 30; i++) {
    const key = shiftDateKey(today, -i);
    for (const e of dayEntries(src.data, key)) {
      if (e.cat !== 'food' || Math.abs(timeToSortMinutes(e.time) - nowMin) > 60) continue;
      const text = String(e.text || '').trim();
      if (!text) continue;
      const k = text.toLowerCase();
      const f = seen.get(k) || { text, days: new Set<string>() };
      f.days.add(key);
      seen.set(k, f);
    }
  }
  return [...seen.values()]
    .filter((f) => f.days.size >= 2)
    .sort((a, b) => b.days.size - a.days.size)
    .slice(0, max)
    .map((f) => ({ text: f.text, days: f.days.size }));
}
