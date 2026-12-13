// Weekly review (Part B #7): every Sunday evening, three short lines about the week (Monday to Sunday): what went
// well, what slipped, and one small thing to try next week. It asks the existing AI function; when AI is off or
// does not answer, the lines are written from the week's numbers instead. The result is kept in the synced
// settings (`weekReview`, by the week's Monday), so it is made once a week.
import type { AllData, Settings } from '../storage/types';
import { getTodayKey, keyToDate, mondayOf, shiftDateKey, type DayKey } from '../time/day';
import { sleepHours } from '../insights/trends';
import { waterTotalOf } from '../water/amount';
import { cafCutoff, cafDay } from './caffeine';
import { habitsOn } from './habits';
import { dosesOn } from './meds';

/** From 6 pm on Sunday (the 4 AM day) until the end of that day. */
export const REVIEW_HOUR = 18;
export const REVIEW_TIMEOUT_MS = 20000;
/** How many weeks of reviews are kept. */
export const REVIEW_KEEP = 8;

export interface WeekReview {
  well: string;
  slipped: string;
  next: string;
  /** written by AI (true) or from the numbers (false) */
  ai: boolean;
  at: number;
}

export interface WeekNumbers {
  monday: DayKey;
  days: number;
  goalDays: number;
  avgWater: number;
  todosDone: number;
  todosOpen: number;
  habitsDone: number;
  habitsDue: number;
  sleepAvg: number;
  sleepNights: number;
  lateCaf: number;
  dosesTaken: number;
  dosesDue: number;
}

/** Is it time for this week's review (Sunday, 6 pm or later, on the 4 AM day)? */
export function reviewTime(now: Date): boolean {
  const k = getTodayKey(now);
  if (keyToDate(k).getDay() !== 0) return false;
  const h = now.getHours();
  return h >= REVIEW_HOUR || h < 4;
}

export function weekNumbers(data: AllData, s: Settings, now: Date): WeekNumbers {
  const today = getTodayKey(now);
  const monday = mondayOf(today);
  const target = +(s.waterTarget || 2500);
  const cut = cafCutoff(s);
  const n: WeekNumbers = {
    monday,
    days: 0,
    goalDays: 0,
    avgWater: 0,
    todosDone: 0,
    todosOpen: 0,
    habitsDone: 0,
    habitsDue: 0,
    sleepAvg: NaN,
    sleepNights: 0,
    lateCaf: 0,
    dosesTaken: 0,
    dosesDue: 0,
  };
  let water = 0;
  const sleeps: number[] = [];
  const doneLog = (s.doneLog || {}) as Record<DayKey, string[]>;
  for (let i = 0; i < 7; i++) {
    const k = shiftDateKey(monday, i);
    if (k > today) break;
    n.days++;
    const w = waterTotalOf(data, k);
    water += w;
    if (w >= target) n.goalDays++;
    n.todosDone += Array.isArray(doneLog[k]) ? doneLog[k].length : 0;
    habitsOn(s, k).forEach((x) => {
      n.habitsDue++;
      if (x.done) n.habitsDone++;
    });
    const h = sleepHours(data, k);
    if (!isNaN(h)) sleeps.push(h);
    if (cafDay(data, k, cut).late) n.lateCaf++;
    dosesOn(s, k).forEach((d) => {
      n.dosesDue++;
      if (d.at) n.dosesTaken++;
    });
  }
  n.avgWater = n.days ? Math.round(water / n.days) : 0;
  n.todosOpen = (s.todos || []).filter((t) => t && !t.done).length;
  n.sleepNights = sleeps.length;
  n.sleepAvg = sleeps.length ? sleeps.reduce((a, b) => a + b, 0) / sleeps.length : NaN;
  return n;
}

const hrs = (h: number) => Math.round(h * 10) / 10 + ' h';

/** The prompt for the AI: the week's numbers only (no entries' text). */
export function reviewPrompt(n: WeekNumbers, target: number): string {
  return [
    'You write a short weekly review for a personal daily log app. Plain, warm, simple English. No emojis.',
    'No medical advice or claims. Each line at most 18 words. Use only the numbers below.',
    'Return JSON: {"well": "...", "slipped": "...", "next": "..."}: what went well, what slipped, and one small',
    'thing to try next week.',
    'Week numbers (Monday to Sunday):',
    '- days: ' + n.days,
    '- water goal (' + target + ' ml) met on ' + n.goalDays + ' days, average ' + n.avgWater + ' ml a day',
    '- to-dos done: ' + n.todosDone + ', still open: ' + n.todosOpen,
    n.habitsDue ? '- habits done: ' + n.habitsDone + ' of ' + n.habitsDue : '- habits: none set',
    n.sleepNights
      ? '- sleep: average ' + hrs(n.sleepAvg) + ' over ' + n.sleepNights + ' nights'
      : '- sleep: not logged',
    '- days with caffeine after the cutoff: ' + n.lateCaf,
    n.dosesDue ? '- medicine doses ticked: ' + n.dosesTaken + ' of ' + n.dosesDue : '- medicines: none set',
  ].join('\n');
}

export function reviewRequest(n: WeekNumbers, target: number): unknown {
  return {
    contents: [{ parts: [{ text: reviewPrompt(n, target) }] }],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: { well: { type: 'STRING' }, slipped: { type: 'STRING' }, next: { type: 'STRING' } },
        required: ['well', 'slipped', 'next'],
      },
    },
  };
}

const clean = (t: unknown) =>
  String(t || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

/** The AI's answer as three lines, or null when it is not usable. */
export function parseReview(text: string | null, nowMs: number): WeekReview | null {
  if (!text) return null;
  try {
    const m = /\{[\s\S]*\}/.exec(text);
    const j = JSON.parse(m ? m[0] : text) as Record<string, unknown>;
    const r = { well: clean(j.well), slipped: clean(j.slipped), next: clean(j.next) };
    if (!r.well || !r.slipped || !r.next) return null;
    return { ...r, ai: true, at: nowMs };
  } catch {
    return null;
  }
}

/** Three lines from the numbers alone (AI off or no answer). */
export function fallbackReview(n: WeekNumbers, target: number, nowMs: number): WeekReview {
  const habitPct = n.habitsDue ? n.habitsDone / n.habitsDue : -1;
  const goodWater = n.days && n.goalDays / n.days >= 0.5;
  const well =
    n.goalDays >= 4
      ? 'You reached your water goal on ' + n.goalDays + ' days this week.'
      : habitPct >= 0.7
        ? 'You kept up your habits: ' + n.habitsDone + ' of ' + n.habitsDue + ' done.'
        : n.todosDone >= 3
          ? 'You finished ' + n.todosDone + ' to-dos this week.'
          : n.sleepNights >= 3 && n.sleepAvg >= 7
            ? 'You slept ' + hrs(n.sleepAvg) + ' a night on average.'
            : 'You kept logging this week, and that is the base for everything else.';
  const slipped = !goodWater
    ? 'Water fell short of ' + target + ' ml on ' + (n.days - n.goalDays) + ' days.'
    : n.lateCaf >= 2
      ? 'Caffeine came after your cutoff on ' + n.lateCaf + ' days.'
      : habitPct >= 0 && habitPct < 0.5
        ? 'Habits slipped: ' + n.habitsDone + ' of ' + n.habitsDue + ' done.'
        : n.sleepNights >= 3 && n.sleepAvg < 7
          ? 'Sleep was ' + hrs(n.sleepAvg) + ' a night on average.'
          : 'Nothing big slipped this week.';
  const next = !goodWater
    ? 'Try one glass of water before lunch every day.'
    : n.lateCaf >= 2
      ? 'Try your last chai or coffee before your cutoff.'
      : n.sleepNights >= 3 && n.sleepAvg < 7
        ? 'Try going to bed 20 minutes earlier on two nights.'
        : 'Pick one small habit and do it on three days.';
  return { well, slipped, next, ai: false, at: nowMs };
}

type Store = Record<DayKey, WeekReview>;
export function reviewOf(s: Settings, monday: DayKey): WeekReview | null {
  const w = s.weekReview && typeof s.weekReview === 'object' ? (s.weekReview as Store)[monday] : null;
  return w && w.well ? w : null;
}
/** Keep this week's review and the last few. */
export function reviewSave(s: Settings, monday: DayKey, r: WeekReview): Settings {
  const all = { ...((s.weekReview as Store) || {}), [monday]: r };
  const keys = Object.keys(all).sort().reverse().slice(0, REVIEW_KEEP);
  const out: Store = {};
  keys.forEach((k) => (out[k] = all[k]));
  return { ...s, weekReview: out };
}
