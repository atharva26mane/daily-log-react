// Bathroom visits with a urine colour (4 levels, the same as the water plan's urine signal: very light, light,
// yellow, dark), and what they do to the water plan and the bottle steps.
// A visit is a diary entry in the day's list (cat "symptoms", signal: true, urine: 0..3), so it syncs with the day
// and shows in History. Entries saved by the Track signal sheet count too (their 8-step colour is mapped to 4).
//
// Rules (gentle, inside the plan's own limits):
// - Bottle gap: dark urine or few visits -> 15 min between steps; light urine or frequent visits -> 20 min;
//   20 min when there is no urine data today.
// - Dark colour (the newest visit, within 3 h): the next sip comes a little sooner and today's goal goes up a little.
// - Very light colour plus frequent visits (3 or more in 2 h): sips are spaced a little more.
import type { AllData, Entry } from '../storage/types';
import { getTodayKey, pad2, shiftDateKey } from '../time/day';
import { clock12 } from './bottlePace';

export const URINE_LEVELS = ['Very light', 'Light', 'Yellow', 'Dark'] as const;
export type UrineLevel = 0 | 1 | 2 | 3;
/** Words in the saved entry, as the old app reads them ("Signal: dark yellow urine"). */
export const URINE_WORDS = ['very light', 'light', 'yellow', 'dark yellow'] as const;

/** Freshness of a colour for the plan (same as the water plan's signals). */
export const URINE_FRESH_MS = 180 * 60000;
/** "Frequent": this many visits within FREQ_WINDOW_MS. */
export const FREQ_VISITS = 3;
export const FREQ_WINDOW_MS = 120 * 60000;
/** "Few visits": none in this long (while there is urine data today). */
export const FEW_VISITS_MS = 4 * 60 * 60000;
export const GAP_DARK_MIN = 15;
export const GAP_LIGHT_MIN = 20;
/** Dark urine: the next sip moves this much sooner, and the goal goes up this much. */
export const SOONER_MIN = 15;
export const DARK_GOAL_PCT = 5;
/** Very light and frequent: the next sip moves this much later. */
export const LATER_MIN = 20;

export interface Visit {
  at: number;
  v: UrineLevel;
}

const OLD_WORDS: [RegExp, UrineLevel][] = [
  [/\b(brown|honey|amber|dark yellow|dark)\s+urine|urine\s+(brown|honey|amber|dark yellow|dark)\b/i, 3],
  [/\byellow\s+urine|urine\s+yellow\b/i, 2],
  [/\b(light yellow|pale straw|light)\s+urine|urine\s+(light yellow|pale straw|light)\b/i, 1],
  [/\b(clear|very light|whitish)\s+urine|urine\s+(clear|very light|whitish)\b/i, 0],
];

/** The urine level of a diary entry, or null when it is not a visit. */
export function visitLevel(e: Entry | null | undefined): UrineLevel | null {
  if (!e) return null;
  const u = e.urine;
  if (typeof u === 'number' && u >= 0 && u <= 3) return Math.round(u) as UrineLevel;
  if (!e.signal || typeof e.text !== 'string') return null;
  for (const [re, v] of OLD_WORDS) if (re.test(e.text)) return v;
  return null;
}

/** Visits of today and yesterday (by entry time), oldest first, none in the future. */
export function visitsOf(data: AllData, nowMs: number): Visit[] {
  const key = getTodayKey(new Date(nowMs));
  const out: Visit[] = [];
  [shiftDateKey(key, -1), key].forEach((k) => {
    const list: Entry[] = Array.isArray(data[k]) ? data[k] : [];
    list.forEach((e) => {
      const v = visitLevel(e);
      const at = Number(e.createdAt) || 0;
      if (v !== null && at > 0 && at <= nowMs + 60000) out.push({ at, v });
    });
  });
  return out.sort((a, b) => a.at - b.at);
}

/** Visits since the start of today (4 AM day). */
export function todayVisits(visits: readonly Visit[], nowMs: number): Visit[] {
  const key = getTodayKey(new Date(nowMs));
  return visits.filter((x) => getTodayKey(new Date(x.at)) === key);
}

export interface UrineState {
  /** Newest visit today, or null. */
  last: Visit | null;
  /** Visits within the last 2 h. */
  recent: number;
  /** Newest visit is yellow or dark and fresh. */
  dark: boolean;
  /** Newest visit is very light and 3+ visits in 2 h. */
  lightFrequent: boolean;
  /** Minutes between bottle steps: 15 or 20. */
  gapMin: 15 | 20;
  /** Why the gap is what it is (for small text), '' for the default. */
  gapWhy: string;
}

export function urineState(visits: readonly Visit[], nowMs: number): UrineState {
  const today = todayVisits(visits, nowMs);
  const last = today.length ? today[today.length - 1] : null;
  const recent = visits.filter((x) => x.at > nowMs - FREQ_WINDOW_MS && x.at <= nowMs + 60000).length;
  const fresh = !!last && nowMs - last.at <= URINE_FRESH_MS;
  const dark = fresh && (last as Visit).v >= 2;
  const frequent = recent >= FREQ_VISITS;
  const lightFrequent = fresh && (last as Visit).v === 0 && frequent;
  let gapMin: 15 | 20 = 20;
  let gapWhy = '';
  if (!last) gapMin = 20;
  else if (frequent || (fresh && last.v <= 1)) {
    gapMin = 20;
    gapWhy = frequent ? 'Every 20 min: ' + recent + ' visits in 2 hours' : 'Every 20 min: light urine';
  } else if (dark) {
    gapMin = 15;
    gapWhy = 'Every 15 min: darker urine at ' + clock12(last.at);
  } else if (nowMs - last.at >= FEW_VISITS_MS) {
    gapMin = 15;
    gapWhy = 'Every 15 min: no visit since ' + clock12(last.at);
  }
  return { last, recent, dark, lightFrequent, gapMin, gapWhy };
}

/** Shortcut from the day data. */
export function urineNow(data: AllData, nowMs: number): UrineState {
  return urineState(visitsOf(data, nowMs), nowMs);
}

/**
 * The water plan's sip time and goal after the urine rules. `at` is the planned next sip (ms). Returns the new time,
 * the % to add to the goal, and the small reason line ('' when nothing moved).
 */
export function urineNudge(s: UrineState, at: number, nowMs: number): { at: number; goalPct: number; why: string } {
  if (s.dark && s.last) {
    const to = Math.max(nowMs, at - SOONER_MIN * 60000);
    return {
      at: to,
      goalPct: DARK_GOAL_PCT,
      why: to < at ? 'Moved sooner: darker urine at ' + clock12(s.last.at) : 'Goal up a little: darker urine',
    };
  }
  if (s.lightFrequent && s.last) {
    return {
      at: at + LATER_MIN * 60000,
      goalPct: 0,
      why: 'Spaced out: very light urine, ' + s.recent + ' visits in 2 hours',
    };
  }
  return { at, goalPct: 0, why: '' };
}

/** The diary entry one visit makes. */
export function visitEntry(v: UrineLevel, nowMs: number, rand: () => number = Math.random): Entry {
  const d = new Date(nowMs);
  return {
    id: nowMs + '-ur' + rand().toString(36).slice(2, 5),
    text: 'Signal: ' + URINE_WORDS[v] + ' urine',
    cat: 'symptoms',
    time: pad2(d.getHours()) + ':' + pad2(d.getMinutes()),
    createdAt: nowMs,
    signal: true,
    urine: v,
  };
}

/** Toast and widget line after a log: "Logged: dark urine at 2:10 pm". */
export function visitToast(v: UrineLevel, nowMs: number): string {
  return 'Logged: ' + URINE_LEVELS[v].toLowerCase() + ' urine at ' + clock12(nowMs);
}
