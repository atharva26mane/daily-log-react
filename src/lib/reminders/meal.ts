// Meal-linked reminders: "after lunch", "before dinner", "post breakfast", "khane ke baad".
// A reminder linked to a meal fires a set gap after or before that meal on each day, not at a fixed clock time:
// - After: meal time + gap. Today's meal time comes from a food entry for that meal, else today's check-in card
//   (its "yes" or the time picked there), else the usual meal time in Settings. So it moves when the meal is late or early.
// - Before: usual meal time - gap. When the meal is logged earlier than that, it fires at once (if the meal was just
//   now), or is skipped for today when the meal is already over.
// The reminder keeps a plain `time` too (the usual-based one), so older screens still sort and show it.
import { ckDay, ckMeals, restoreMeals, type Meal } from '../checkins/slots';
import { ckToMin, hm } from '../checkins/time';
import type { AllData, CustomReminder, Entry, Settings } from '../storage/types';
import { getTodayKey, keyToDate, pad2, shiftDateKey } from '../time/day';

export type MealRel = 'before' | 'after';
export interface MealLink {
  meal: Meal;
  rel: MealRel;
  /** minutes after or before the meal */
  gap: number;
}

export const MEALS: readonly Meal[] = ['breakfast', 'lunch', 'dinner'];
export const MEAL_GAPS: Record<MealRel, readonly number[]> = { after: [15, 20, 30], before: [15, 30, 45] };
export const MEAL_GAP_DEFAULT: Record<MealRel, number> = { after: 20, before: 30 };
/** A food entry this close to the usual time belongs to that meal (minutes). */
export const MEAL_MATCH_MIN = 150;
/** A meal logged early is "just now" (fire a before-reminder at once) for this long; after it, the meal is over. */
export const MEAL_NOW_MIN = 30;

const MEAL_WORD: Record<string, Meal> = {
  breakfast: 'breakfast',
  nashta: 'breakfast',
  naashta: 'breakfast',
  lunch: 'lunch',
  dinner: 'dinner',
  supper: 'dinner',
};
const MEAL_W = '(breakfast|nashta|naashta|lunch|dinner|supper|meals?|food|eating|khana|khaana|khane|khaane)';
const AFTER_EN = new RegExp('\\b(after|post)[-\\s]+(?:(?:my|the|your)\\s+)?' + MEAL_W + '\\b', 'i');
const BEFORE_EN = new RegExp('\\b(before|pre)[-\\s]+(?:(?:my|the|your)\\s+)?' + MEAL_W + '\\b', 'i');
const HI = new RegExp('\\b' + MEAL_W + '\\s+(?:ke|k|se|ka)?\\s*(baad|bad|pehle|pahle|phle)\\b', 'i');
const GAP_RE = /\b(\d{1,3})\s*(?:min(?:ute)?s?|m)\s+(?=(?:after|before|post|pre)\b)/i;
const GAP_HI_RE = /\b(\d{1,3})\s*(?:min(?:ute)?s?|m)\b/i;

export interface MealFound {
  meal: Meal | null;
  rel: MealRel;
  /** gap the text names ("30 min after lunch"), if any */
  gap: number | null;
  /** the words that matched, to take out of the label */
  phrase: string;
}

/** Finds "after lunch", "before dinner", "post breakfast", "khane ke baad" and the like. `meal` is null for "food". */
export function findMeal(text: string): MealFound | null {
  const t = String(text || '');
  let m = AFTER_EN.exec(t);
  let rel: MealRel = 'after';
  let word = '';
  let phrase = '';
  if (m) {
    word = m[2];
    phrase = m[0];
  } else if ((m = BEFORE_EN.exec(t))) {
    rel = 'before';
    word = m[2];
    phrase = m[0];
  } else if ((m = HI.exec(t))) {
    word = m[1];
    rel = /^(pehle|pahle|phle)$/i.test(m[2]) ? 'before' : 'after';
    phrase = m[0];
  } else return null;
  const g = GAP_RE.exec(t) || (HI.test(t) ? GAP_HI_RE.exec(t) : null);
  let gap: number | null = null;
  if (g) {
    gap = +g[1];
    phrase = t.slice(t.indexOf(g[0]), t.indexOf(phrase) + phrase.length) || phrase;
  }
  return { meal: MEAL_WORD[word.toLowerCase()] || null, rel, gap, phrase };
}

/** The nearest allowed gap for this side (15/20/30 after, 15/30/45 before). */
export function fitGap(rel: MealRel, gap: number | null | undefined): number {
  if (gap == null || !(gap > 0)) return MEAL_GAP_DEFAULT[rel];
  return MEAL_GAPS[rel].reduce((a, b) => (Math.abs(b - gap) < Math.abs(a - gap) ? b : a));
}

/** Usual meal times in minutes (Settings meal times, app defaults 08:30 / 13:00 / 20:30). */
export function usualMealMin(settings: Settings, meal: Meal): number {
  return ckToMin(ckMeals(settings)[meal]) as number;
}

/**
 * Which meal a plain "after food" means: the meal nearest a time the text gives, else a word for the part of the
 * day (subah / morning, dopahar / afternoon, raat / night), else the next meal from now (breakfast after dinner).
 */
export function guessMeal(text: string, settings: Settings, now: Date, timeHint?: string | null): Meal {
  const t = String(text || '').toLowerCase();
  const hint = timeHint ? ckToMin(timeHint) : null;
  if (hint != null) return nearestMeal(settings, hint);
  if (/\b(subah|morning|savere|sawere)\b/.test(t)) return 'breakfast';
  if (/\b(dopahar|dopehar|afternoon|noon|din)\b/.test(t)) return 'lunch';
  if (/\b(raat|night|evening|shaam|sham|tonight)\b/.test(t)) return 'dinner';
  const n = now.getHours() * 60 + now.getMinutes();
  return MEALS.find((m) => usualMealMin(settings, m) > n) || 'breakfast';
}

export function nearestMeal(settings: Settings, min: number): Meal {
  return MEALS.reduce((a, b) =>
    Math.abs(usualMealMin(settings, b) - min) < Math.abs(usualMealMin(settings, a) - min) ? b : a,
  );
}

/** A full link from typed or AI words, or null when they name no meal. */
export function mealLinkOf(text: string, settings: Settings, now: Date, timeHint?: string | null): MealLink | null {
  const f = findMeal(text);
  if (!f) return null;
  return { meal: f.meal || guessMeal(text, settings, now, timeHint), rel: f.rel, gap: fitGap(f.rel, f.gap) };
}

/** The label without the meal words and "remind me to": "take vitamin D after lunch" -> "take vitamin D". */
export function stripMeal(text: string): string {
  const f = findMeal(text);
  let t = String(text || '');
  if (f) t = t.replace(f.phrase, ' ');
  return t
    .replace(/^\s*(please\s+)?(remind\s+me\s+(to\s+)?|reminder\s+(to\s+)?)/i, '')
    .replace(/\b(every\s*day|daily|roz|rozana)\b/gi, ' ')
    .replace(/\s+(at|ke|ka|se)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.-]+|[\s,.-]+$/g, '');
}

/** "After lunch" / "Before dinner". */
export function mealName(x: Pick<MealLink, 'meal' | 'rel'>): string {
  return (x.rel === 'after' ? 'After ' : 'Before ') + x.meal;
}
/** "20 min after lunch". */
export function mealGapText(x: MealLink): string {
  return x.gap + ' min ' + x.rel + ' ' + x.meal;
}

/** The usual-based clock time ("13:20" for 20 min after a 13:00 lunch), kept in the reminder's `time`. */
export function mealPlannedHHMM(x: MealLink, settings: Settings): string {
  const u = usualMealMin(settings, x.meal);
  return hm(x.rel === 'after' ? u + x.gap : u - x.gap);
}

const entryMin = (e: Entry): number | null => ckToMin(e.time);

export interface MealToday {
  /** meal time today in day minutes (00:00 = 0) */
  min: number;
  src: 'food' | 'checkin' | 'usual';
  /** when the food entry was logged (ms), for an early meal */
  loggedAt?: number;
}

/**
 * Today's time for a meal: a food entry for it (the earliest close to its usual time, and nearer to it than to the
 * other meals), else today's check-in card for it (its "yes" or the time picked there, which the check-in already
 * saved as the meal time), else the usual time.
 */
export function mealToday(data: AllData, settings: Settings, meal: Meal, now: Date): MealToday {
  const key = getTodayKey(now);
  const usual = usualMealMin(settings, meal);
  const list = Array.isArray(data[key]) ? data[key] : [];
  let best: Entry | null = null;
  let bestMin = 0;
  list.forEach((e) => {
    if (!e || e.cat !== 'food') return;
    // Ask G: an entry saved as another meal (a snack at 11, a drink) is not this meal
    if (typeof e.meal === 'string' && e.meal !== meal) return;
    if (typeof e.caf === 'string') return;
    const m = entryMin(e);
    if (m == null || Math.abs(m - usual) > MEAL_MATCH_MIN) return;
    if (nearestMeal(settings, m) !== meal) return;
    if (!best || m < bestMin) {
      best = e;
      bestMin = m;
    }
  });
  if (best) return { min: bestMin, src: 'food', loggedAt: Number((best as Entry).createdAt) || undefined };
  const ck = ckDay(settings, key)[meal] as Record<string, unknown> | undefined;
  const ans = ck ? ck['time_' + meal] : undefined;
  if (typeof ans === 'number' && ans >= 0 && ans <= 4) return { min: usual, src: 'checkin' };
  return { min: usual, src: 'usual' };
}

export type MealFireState = 'planned' | 'moved' | 'now' | 'skip';
export interface MealFire {
  /** when it fires (ms), null when it is skipped */
  at: number | null;
  /** the usual-based time (ms) */
  planned: number;
  state: MealFireState;
  meal: MealToday;
}

/** Midnight of the 4 AM day `now` is in, plus `d` days: before 4 AM that is yesterday's date, like its food log. */
function dayBase(now: Date, d: number): number {
  const t = keyToDate(getTodayKey(now));
  t.setDate(t.getDate() + d);
  return t.getTime();
}

/** When a meal-linked reminder fires today (d = 0) or tomorrow (d = 1, from the usual time). */
export function mealFire(x: MealLink, data: AllData, settings: Settings, now: Date, d = 0): MealFire {
  const base = dayBase(now, d);
  // a meal moved "for today" in a check-in does not move other days
  const restored = restoreMeals(settings, shiftDateKey(getTodayKey(now), d));
  if (restored) settings = restored;
  const usual = usualMealMin(settings, x.meal);
  const planned = base + (x.rel === 'after' ? usual + x.gap : usual - x.gap) * 60000;
  if (d !== 0) return { at: planned, planned, state: 'planned', meal: { min: usual, src: 'usual' } };
  const M = mealToday(data, settings, x.meal, now);
  if (x.rel === 'after') {
    const at = base + (M.min + x.gap) * 60000;
    // an early meal logged after its reminder's time had passed: that reminder has not rung yet, so it rings now
    if (M.loggedAt && at <= M.loggedAt && planned > M.loggedAt)
      return { at: M.loggedAt + 2 * 60000, planned, state: 'now', meal: M };
    return { at, planned, state: at !== planned ? 'moved' : 'planned', meal: M };
  }
  // before: an early meal fires it at once, or skips it once the meal is over
  if (M.src === 'food' && base + M.min * 60000 < planned) {
    const mealMs = base + M.min * 60000;
    const logged = M.loggedAt && M.loggedAt > mealMs ? M.loggedAt : mealMs;
    if (now.getTime() - mealMs <= MEAL_NOW_MIN * 60000)
      return { at: logged + 2 * 60000, planned, state: 'now', meal: M };
    return { at: null, planned, state: 'skip', meal: M };
  }
  return { at: planned, planned, state: 'planned', meal: M };
}

const hhmm = (ms: number) => {
  const d = new Date(ms);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
};

/** The small reason line: "After lunch · moved to 13:52", "Before dinner · now, dinner was early". */
export function mealReason(x: MealLink, f: MealFire): string {
  const name = mealName(x);
  if (f.state === 'moved' && f.at != null) return name + ' · moved to ' + hhmm(f.at);
  if (f.state === 'now') return name + ' · now, ' + x.meal + ' was early';
  if (f.state === 'skip') return name + ' · skipped today, ' + x.meal + ' was early';
  return mealGapText(x);
}

/** The time a list or Home shows for it today ("13:52"), or the usual-based time when skipped. */
export function mealShowTime(f: MealFire): string {
  return hhmm(f.at != null ? f.at : f.planned);
}

/** A reminder with a meal link: valid meal, side and gap. */
export function mealOf(x: Pick<CustomReminder, 'meal'> | null | undefined): MealLink | null {
  const m = x && x.meal;
  if (!m || MEALS.indexOf(m.meal) < 0 || (m.rel !== 'before' && m.rel !== 'after')) return null;
  return { meal: m.meal, rel: m.rel, gap: fitGap(m.rel, m.gap) };
}

/** Keeps each meal-linked reminder's plain time in step with the usual meal times (after Settings or a check-in). */
export function syncMealTimes(list: readonly CustomReminder[], settings: Settings): CustomReminder[] | null {
  let changed = false;
  const out = list.map((x) => {
    const l = mealOf(x);
    if (!l) return x;
    const t = mealPlannedHHMM(l, settings);
    if (t === x.time) return x;
    changed = true;
    return { ...x, time: t };
  });
  return changed ? out : null;
}

/**
 * The meal link of one AI reminder: from the AI's own meal/rel/gap fields when they are valid, else from the meal
 * words in its label, else (one reminder only) from the user's own words. A gap the user typed ("30 min after
 * lunch") wins over the AI's default.
 */
export function aiMealLink(
  e: { label?: string; meal?: string; rel?: string; gap?: number } | null | undefined,
  userText: string,
  count: number,
  settings: Settings,
  now: Date,
): MealLink | null {
  if (!e) return null;
  const fromWords =
    mealLinkOf(e.label || '', settings, now) || (count === 1 ? mealLinkOf(userText, settings, now) : null);
  const meal = (MEALS as readonly string[]).includes(e.meal || '') ? (e.meal as Meal) : null;
  const rel: MealRel | null = e.rel === 'before' || e.rel === 'after' ? e.rel : null;
  if (meal && rel) {
    const said = findMeal(e.label || '') || (count === 1 ? findMeal(userText) : null);
    const typed = said && said.rel === rel ? said.gap : null;
    return { meal, rel, gap: fitGap(rel, typed || e.gap) };
  }
  return fromWords;
}
