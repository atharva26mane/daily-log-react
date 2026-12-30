// Ask G: the AI chat understands meals, drinks and corrections.
// - A food card's meal (Breakfast, Lunch, Snack, Dinner) comes from the user's words first ("as midday snack",
//   "for breakfast", "nashta", "tiffin"), and only when no meal word is said, from the time and the user's own
//   meal times in Settings, with Snack in between.
// - A caffeine drink with no number (adrak chai, coffee, tea) is 1 cup, shown with a stepper, saved with `caf`.
// - One message with several things ("2 idlis and adrak chai") becomes one card per thing.
import { matchedCats, type CategoryState } from '../categories/categories';
import { usualMealMin } from '../reminders/meal';
import type { Settings } from '../storage/types';
import { cafOf } from '../track/caffeine';
import { dayMinutes, getCurrentHHMM, type HHMM } from '../time/day';
import { findTimes } from '../nlp/times';
import { FUTURE_RE, NEG_RE } from './local';
import type { Proposal } from './types';

export type MealTag = 'breakfast' | 'lunch' | 'snack' | 'dinner';
export const MEAL_TAG_NAME: Record<MealTag, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  snack: 'Snack',
  dinner: 'Dinner',
};

// "tiffin" is taken as a snack (the simplest default; a packed lunch can be fixed with "make it lunch").
const WORDS: [RegExp, MealTag][] = [
  [/\b(?:(?:mid-?day|midday|evening|morning|night|late)\s+)?snacks?\b|\btiffin\b|\bnibbles?\b/g, 'snack'],
  [/\bbreakfast\b|\bnaa?shta\b|\bbrunch\b/g, 'breakfast'],
  [/\blunch\b|\bdopahar ka kh+a+na\b/g, 'lunch'],
  [/\bdinner\b|\bsupper\b|\braat ka kh+a+na\b/g, 'dinner'],
];

/** Every meal word in a line, in order, with whether it is negated ("not lunch"). */
function mealHits(text: string): { tag: MealTag; at: number; not: boolean }[] {
  const t = String(text || '').toLowerCase();
  const out: { tag: MealTag; at: number; not: boolean }[] = [];
  WORDS.forEach(([re, tag]) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(t))) {
      const before = t.slice(Math.max(0, m.index - 8), m.index);
      out.push({ tag, at: m.index, not: /\b(?:not|no|nahi|nahin)\s+(?:a\s+|the\s+)?$/.test(before) });
    }
  });
  return out.sort((a, b) => a.at - b.at);
}

/** The meal the user's words name ("not lunch but snack" -> snack), or null. */
export function mealWord(text: string): MealTag | null {
  const hits = mealHits(text).filter((h) => !h.not);
  return hits.length ? hits[hits.length - 1].tag : null;
}

/** The meal a complaint says is wrong ("you are adding it as Lunch" -> lunch). */
export function mealNamedWrong(text: string): MealTag | null {
  const hits = mealHits(text);
  if (COMPLAINT_RE.test(text)) return hits.length ? hits[hits.length - 1].tag : null;
  const neg = hits.filter((h) => h.not);
  return neg.length ? neg[neg.length - 1].tag : null;
}

/**
 * The meal by the time, from the user's own meal times (Settings, defaults 08:30 / 13:00 / 20:30):
 * up to an hour after breakfast is Breakfast, an hour before to 1.5 hours after lunch is Lunch,
 * from an hour before dinner to the 4 AM day end is Dinner, anything in between is a Snack.
 */
export function mealByTime(time: string, settings: Settings): MealTag {
  const m = dayMinutes(/^\d{1,2}:\d{2}$/.test(time) ? time : '12:00');
  const B = dayMinutes(hm(usualMealMin(settings, 'breakfast')));
  const L = dayMinutes(hm(usualMealMin(settings, 'lunch')));
  const D = dayMinutes(hm(usualMealMin(settings, 'dinner')));
  if (m <= B + 60) return 'breakfast';
  if (m >= L - 60 && m <= L + 90) return 'lunch';
  if (m >= D - 60) return 'dinner';
  return 'snack';
}
const hm = (min: number) =>
  String(Math.floor(min / 60) % 24).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');

/** The meal for a food card: the user's words first, then the time. */
export function mealFor(text: string, time: string, settings: Settings): MealTag {
  return mealWord(text) || mealByTime(time, settings);
}

// ---------- caffeine drinks ----------
const NUM_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4 };
// "2 cups chai", "2x chai", "2 chai", "a chai", "one cup of chai"
const COUNT_RE =
  /^(?:(\d{1,2}|a|an|one|two|three|four|ek|do|teen)(?:\s*x\b\s*|\b\s*(?:x\s*)?)(?:cups?|mugs?|glass(?:es)?|kulhads?|cutting)?\s*(?:of\s+)?)/i;
// "chai x2", "chay 2 glass", "chai 2 times"
const COUNT_AFTER_RE = /\s*(?:x\s*(\d{1,2})|(\d{1,2})\s*(?:cups?|times|glass(?:es)?|mugs?))\s*$/i;

/** "2 cups coffee" -> { name: 'coffee', cups: 2, caf: 'coffee' }; null when the words are not a caffeine drink. */
export function drinkOf(part: string): { name: string; cups: number; caf: string; counted: boolean } | null {
  const raw = String(part || '').trim();
  const d = cafOf({ id: '', text: raw, cat: 'food', time: '00:00', createdAt: 0 });
  if (!d) return null;
  let cups = 1;
  let counted = false;
  let name = raw;
  const m = COUNT_RE.exec(name);
  if (m && m[0].trim()) {
    const n = /^\d+$/.test(m[1]) ? +m[1] : NUM_WORDS[m[1].toLowerCase()] || 1;
    // "a cup of", "2 cups", "one" count; a bare "a" before the drink ("a chai") is 1 too
    cups = n;
    counted = /^\d+$/.test(m[1]) || !!NUM_WORDS[m[1].toLowerCase()];
    name = name.slice(m[0].length);
  }
  const a = COUNT_AFTER_RE.exec(name);
  if (a) {
    cups = +(a[1] || a[2]);
    counted = true;
    name = name.slice(0, a.index);
  }
  name = name.replace(/^(?:of|cups?|mugs?)\s+/i, '').trim();
  if (!name) return null;
  return { name, cups: Math.max(1, Math.min(9, cups)), caf: d.id, counted };
}

/** The text of a drink card: "1 cup adrak chai", "2 cups coffee". */
export function drinkText(name: string, cups: number): string {
  return cups + (cups === 1 ? ' cup ' : ' cups ') + name;
}

/** A drink card's cups changed (the stepper, or "make it 2"). */
export function setCups(p: Proposal, cups: number): Proposal {
  const n = Math.max(1, Math.min(9, Math.round(cups)));
  p.cups = n;
  if (p.drink) p.text = drinkText(p.drink, n);
  return p;
}

/** Fill a food card's meal, and turn a caffeine drink into a drink card (1 cup unless a number was said). */
export function tagCard(p: Proposal, userText: string, settings: Settings): Proposal {
  if (p.cat !== 'food' || p.status !== 'pending') return p;
  if (!p.drink) {
    const d = drinkOf(p.text);
    if (d) {
      p.drink = d.name;
      p.caf = d.caf;
      p.cups = d.cups;
      p.text = drinkText(d.name, d.cups);
      return p;
    }
  } else return p;
  if (!p.mealTag) p.mealTag = mealFor(userText, p.time, settings);
  return p;
}

// ---------- one line -> one card per thing ----------
const EAT_RE =
  /\b(had|have had|ate|eaten|eat|eating|drank|drunk|drink|drinking|took|khaya|kha liya|khaa liya|piya|pee liya|pi liya)\b/i;
const SPLIT_RE = /\s*(?:,|&|\+|;|\band\b|\balso\b|\baur\b|\bplus\b|\bthen\b)\s*/i;
const LEAD_FILL =
  /^(?:(?:i|i've|ive|i have|have|had|ate|eaten|eat|drank|drunk|drink|took|just|some|also|then|today|tonight|now|this morning|this evening)\s+)+/i;
const TAIL_FILL =
  /(?:\s+(?:also|too|as well|today|tonight|now|this morning|this evening|khaya|kha liya|piya|pee liya))+$/i;
const MEAL_PHRASE =
  /\b(?:for|as|in|at|during|with)\s+(?:my\s+|a\s+|the\s+)?(?:(?:mid-?day|midday|evening|morning|night|late)\s+)?(?:snacks?|breakfast|lunch|dinner|supper|tiffin|nashta|naashta|brunch|raat ka kh+a+na|dopahar ka kh+a+na)\b|\b(?:(?:mid-?day|midday|evening|morning|night|late)\s+)?(?:snacks?|breakfast|lunch|dinner|supper|tiffin|nashta|naashta|brunch|raat ka kh+a+na|dopahar ka kh+a+na)\s*[:-]?/gi;
const TIME_PHRASE =
  /\b(?:at|by|@|around|about)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?|(?<![\d.])\d{1,2}[:.]\d{2}(?![\d.])(?!\s*(?:kg|gm?s?|ml|lit(?:re|er)s?|ltrs?|l|pcs?|nos?|%)\b)\s*(?:am|pm)?|\b\d{1,2}\s*(?:am|pm)\b/gi;
const DAYPART = /\b(today|tonight|this morning|this evening|in the (?:morning|evening|afternoon))\b/gi;

function cleanPart(p: string): string {
  return p
    .replace(TIME_PHRASE, ' ')
    .replace(MEAL_PHRASE, ' ')
    .replace(DAYPART, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(LEAD_FILL, '')
    .replace(TAIL_FILL, '')
    .replace(/^[\s,.:-]+|[\s,.!-]+$/g, '')
    .trim();
}

/** Clock times in a line; "midday snack" is a meal, not 12:00. */
export function timesIn(text: string) {
  return findTimes(String(text || '').replace(/\bmid-?day\s+(?=snacks?\b|tiffin\b|meal\b)/gi, ''));
}

export interface MealParse {
  items: Proposal[];
  reply: string;
}

const Q_RE = /\?|^\s*(how|what|when|why|which|where|should|can|could|is|are|kya|kab|kaise|kitna)\b/i;
/** "ate nothing", "had none", "nothing today": no food. */
export const NOTHING_RE = /\b(?:nothing|none)\b/i;
const NUMW_HALF = (w: string) => (/^\d/.test(w) ? parseFloat(w) : ({ one: 1, two: 2, three: 3, ek: 1, do: 2 } as Record<string, number>)[w.toLowerCase()] || 0);
const OTHER_RE =
  /\b(felt|feel|feeling|after|before|because|while|since|due to|made me|yesterday|last night|kal|parso|remind|reminder|need to|have to|want to|will|tomorrow|change|edit|delete|remove|update|move|set)\b/i;

/**
 * Food and drink lines worked out here, with no AI call: "i had 2 idlis at 11pm today and adrak chai also"
 * (one card per thing), "2 cups coffee at 4". Null when the line is not plainly food and drink, or the plain
 * parser already does the same (one food thing and no drink).
 */
export function mealParse(raw: string, st: CategoryState, settings: Settings, now: Date): MealParse | null {
  const text = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    // "1 and a half roti" is one amount, not "1" and "a half roti"
    .replace(/\b(\d+|one|two|three|ek|do)\s+and\s+(?:a\s+)?half\b/gi, (_, n: string) => String(NUMW_HALF(n) + 0.5));
  if (!text || text.length > 160 || Q_RE.test(text) || NEG_RE.test(text) || FUTURE_RE.test(text) || OTHER_RE.test(text)) return null;
  // "ate nothing" is not food: the plain parser and the AI decide what to do with it
  if (NOTHING_RE.test(text)) return null;
  const times = timesIn(text);
  const distinct = Array.from(new Set(times.map((f) => f.time)));
  if (distinct.length > 1) return null;
  const guess = times.some((f) => f.ambiguous);
  const said = mealWord(text);
  const parts = text
    .split(SPLIT_RE)
    .map(cleanPart)
    .filter((x) => x && !/^(?:i|it|that|this|some|a|an|the)$/i.test(x));
  if (!parts.length || parts.length > 6) return null;
  const eat = EAT_RE.test(text) || !!said;
  const time: HHMM = (distinct[0] as HHMM) || getCurrentHHMM(now);
  const items: Proposal[] = [];
  let drinks = 0;
  for (const part of parts) {
    const d = drinkOf(part);
    if (d) {
      drinks++;
      items.push({
        cat: 'food',
        text: drinkText(d.name, d.cups),
        time,
        day: 'today',
        status: 'pending',
        drink: d.name,
        caf: d.caf,
        cups: d.cups,
        ...(guess ? { guess: true } : {}),
      });
      continue;
    }
    const cats = matchedCats(part, st);
    if (cats.length > 1 || (cats.length === 1 && cats[0] !== 'food')) return null;
    if (!cats.length && !eat) return null;
    if (part.split(' ').length > 6) return null;
    items.push({
      cat: 'food',
      text: part,
      time,
      day: 'today',
      status: 'pending',
      mealTag: said || mealByTime(time, settings),
      ...(guess ? { guess: true } : {}),
    });
  }
  if (!items.length) return null;
  // the plain parser keeps one food line as it always did (its meal is filled from the words after);
  // a time without am / pm is guessed only for drinks ("2 cups coffee at 4" is 4 pm), food still asks
  if (items.length === 1 && !drinks) return null;
  if (guess && !drinks) return null;
  return { items, reply: mealReply(items) };
}

/** "I will add 2 idlis as Dinner at 11:00 pm and 1 cup adrak chai. Okay?" */
export function mealReply(items: readonly Proposal[]): string {
  const at = (t: string) => t12h(t);
  const food = items.filter((p) => !p.drink);
  const bits = items.map((p) =>
    p.drink
      ? p.text
      : p.text + (food.length === 1 || p === food[food.length - 1] ? ' as ' + MEAL_TAG_NAME[p.mealTag || 'snack'] : ''),
  );
  const t = items[0] ? at(items[0].time) : '';
  const list = bits.length > 1 ? bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1] : bits[0];
  const g = items.some((p) => p.guess) ? ' I guessed ' + t + '. Tell me the time if that is wrong.' : '';
  return 'I will add ' + list + (t ? ' at ' + t : '') + '. Okay?' + g;
}

export function t12h(t: unknown): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ''));
  if (!m) return '';
  const h = +m[1];
  return (h % 12 || 12) + ':' + m[2] + ' ' + (h < 12 ? 'am' : 'pm');
}

// ---------- corrections and complaints ----------
/** Words that start a correction of the cards just shown. */
export const FIX_LEAD_RE =
  /^\s*(?:sorry|sry|oops|ops|no\b|nope|nah|not\b|actually|wait|wrong|that'?s|thats|it'?s (?:wrong|not)|make it|change it|change to|it was|it is|you are|you're|youre|you added|you put|you made|you did|i said|i meant|galat)/i;
/** A complaint about what the app did ("you are adding it as Lunch"). */
export const COMPLAINT_RE =
  /\b(?:you are|you're|youre|you added|you put|you made|you did|you keep|why did you|why is it|it is wrong|it's wrong|its wrong|that'?s wrong|thats wrong|that'?s not right|not right|wrong|galat|keeps? (?:showing|adding|saying|putting|making))\b/i;

/** Is an entry the AI made really the user's own sentence about the app? Then it must never be saved. */
export function looksLikeComplaint(entryText: string, userText: string): boolean {
  const e = norm(entryText);
  const u = norm(userText);
  if (!e) return false;
  if (COMPLAINT_RE.test(entryText) || /^(?:not|no)\s+(?:breakfast|lunch|dinner|snack)\b/i.test(entryText)) return true;
  if (!COMPLAINT_RE.test(userText) && !FIX_LEAD_RE.test(userText)) return false;
  const ew = e.split(' ');
  const uw = new Set(u.split(' '));
  const same = ew.filter((w) => uw.has(w)).length;
  return same / ew.length >= 0.6;
}
const norm = (s: string) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
