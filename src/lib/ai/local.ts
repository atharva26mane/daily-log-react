// The local parser: common lines become cards with no AI call. Ported 1:1 from the old index.html
// (~3665-3737): `NEG_RE`, `DAYW_RE`, `QUEST_RE`, `REL_RE`, `CMD_RE`, `COMPOUND_RE`, `REM_LEAD`, `TODO_LEAD`,
// `stripWhenBits`, `localParse`; and `TYPOS` + `fixTypos` (~4409).
// It is built on the same keywords, so it gives the same category as detectCategory.
import { findCategory, matchedCats, REL_RE, type CategoryState } from '../categories/categories';
import { getCurrentHHMM } from '../time/day';
import type { Settings } from '../storage/types';
import { findTimes } from '../nlp/times';
import { nlpFix } from '../nlp/when';
import { parseWaterAmount, waterAsk } from './water';
import { findMeal, mealGapText, mealLinkOf, mealPlannedHHMM, stripMeal } from '../reminders/meal';
import type { Proposal } from './types';

export { REL_RE };
export const NEG_RE =
  /\b(not|never|skip|skipped|skipping|forgot|forget|missed|miss|without|didn['’]?t|did not|don['’]?t|haven['’]?t|hasn['’]?t|couldn['’]?t|can['’]?t|cannot|won['’]?t|nahi|nahin|nhi|bhool|bhul|bhoola)\b|\bno\b/i;
/** Something still to come is not logged as done. */
export const FUTURE_RE = /\b(will|shall|gonna|going to)\b|\b(?:i|we)['’]ll\b/i;
/** Repeats the local parser cannot express ("every monday", "on 5th", "monthly"): left to the AI. */
const REM_AI_RE =
  /\b(?:every|each)\s+(?!day\b|morning\b|evening\b|night\b)\w+|\b(?:weekly|monthly|yearly|fortnightly)\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)days\b|\b\d{1,2}(?:st|nd|rd|th)\b(?!\s+(?:of\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i;
/** "daily" / "every day" at the start or end of the words (not "daily wear shirts"). */
const DAILY_EDGE_RE = /^(?:daily|every ?day)\b|\b(?:daily|every ?day)[\s.!)]*$/i;
export const DAYW_RE = /\b(yesterday|last night|day before|kal|parso)\b/i;
export const QUEST_RE = /\?|^\s*(how|what|when|why|which|where|should|can|could|is|are|kya|kab|kaise|kitna)\b/i;
export const CMD_RE =
  /\b(?:change|edit|set|turn|switch|move|update|delete|remove|erase|rename|cancel|hide|enable|disable|undo|correct|fix)\b|\b(?:wake|sleep|bed|breakfast|lunch|dinner)\s*(?:time|goal)\b|\bwater\s+(?:goal|plan)\b|\b(?:goal|settings?|theme|signals?|categor(?:y|ies)|text size|copy button|vibration)\b/i;
export const COMPOUND_RE = /\b(and|then|also|aur)\b|[,;&+]/i;
export const REM_LEAD = /^(?:remind me to|remind me|reminder to)\s+/i;
export const TODO_LEAD =
  /^(?:to-?do:?\s*|to do:?\s*|need to\s+|have to\s+|remember to\s+|don'?t forget to\s+)|^(?=(?:buy|call)\b)/i;

/** Reminder label max length; to-do text max length (local parser). */
export const REM_LABEL_MAX = 40;
export const TODO_TEXT_MAX = 80;

export const TYPOS: Readonly<Record<string, string>> = {
  gyn: 'gym',
  gim: 'gym',
  jym: 'gym',
  gymm: 'gym',
  wter: 'water',
  watr: 'water',
  wtr: 'water',
  slp: 'sleep',
  slep: 'sleep',
  tablt: 'tablet',
  tabelt: 'tablet',
  brekfast: 'breakfast',
  breakfst: 'breakfast',
  lucnh: 'lunch',
  dinnr: 'dinner',
  medicin: 'medicine',
  excercise: 'exercise',
  exersice: 'exercise',
  wieght: 'weight',
  weigth: 'weight',
  vitamn: 'vitamin',
  vitamine: 'vitamin',
};

/** Common phone typos are fixed before parsing (a capitalised word stays capitalised). */
export function fixTypos(t: unknown): string {
  return String(t).replace(/[A-Za-z]+/g, (w) => {
    const k = Object.prototype.hasOwnProperty.call(TYPOS, w.toLowerCase()) ? TYPOS[w.toLowerCase()] : undefined;
    return k
      ? w[0] === w[0].toUpperCase() && w.length > 1 && w[1] === w[1].toLowerCase()
        ? k[0].toUpperCase() + k.slice(1)
        : k
      : w;
  });
}

/** "11:30", "11.30 am"; not "0.25" in "0.25 kg paneer" (a quantity). */
export const CLOCK_DECIMAL_RE =
  /(?<![\d.])\d{1,2}[:.]\d{2}(?![\d.])(?!\s*(?:kg|gm?s?|ml|lit(?:re|er)s?|ltrs?|l|pcs?|nos?|%)\b)\s*(?:am|pm|a\.m\.|p\.m\.)?/gi;

/** "ate nothing", "had none": no food to log. */
export const NOTHING_LINE_RE =
  /\b(?:ate|had|drank|eat|drink|khaya|piya)\s+(?:nothing|none)\b|^\s*(?:nothing|none)(?:\s+(?:today|yet|so far|at all))?\s*[.!]?\s*$/i;
const PART_SPLIT_RE = /\s*(?:,|&|\+|;|\band\b|\baur\b|\balso\b|\bplus\b|\bthen\b)\s*/i;

/** Removes clock times and day words from a label. */
export function stripWhenBits(s: unknown): string {
  return String(s || '')
    .replace(/\b\d{1,2}(?::\d{2})?\s*baje\b/gi, ' ')
    .replace(/\b(?:at|by|@)\s*\d{1,2}(?!\d)(?:[:.]\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?/gi, ' ')
    .replace(CLOCK_DECIMAL_RE, ' ')
    .replace(/\b\d{1,2}\s*(?:am|pm)\b/gi, ' ')
    .replace(/\b(today|tomorrow|tmrw|tonight)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:daily|every ?day)\b|\b(?:daily|every ?day)[\s.!)]*$/gi, '')
    .replace(/^[\s,.-]+|[\s,.-]+$/g, '');
}

/** The words without clock times and today / tomorrow, "daily" kept. */
function stripTimes(s: string): string {
  return s
    .replace(/\b(?:at|by|@)\s*\d{1,2}(?!\d)(?:[:.]\d{2})?\s*(?:am|pm)?|\b\d{1,2}(?::\d{2})?\s*(?:am|pm|baje)\b/gi, ' ')
    .replace(/\b(today|tomorrow|tmrw|tonight)\b/gi, ' ')
    .trim();
}

export type LocalParse = { sure: true; items: Proposal[]; reply: string } | { sure: false; why: string; ask: string };

export interface LocalParseCtx {
  st: CategoryState;
  settings: Settings;
  now: Date;
  /** The AI can take a line with more than one thing in it. */
  hasAi?: boolean;
}

/** One line -> cards, or "not sure" (with an optional question to ask instead of calling the AI). */
export function localParse(raw: unknown, ctx: LocalParseCtx): LocalParse {
  const text = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  const no = (why: string, ask?: string): LocalParse => ({ sure: false, why, ask: ask || '' });
  if (!text) return no('empty');
  if (text.length > 120 || text.split(' ').length > 10) return no('long line');
  if (QUEST_RE.test(text)) return no('question');
  if (NOTHING_LINE_RE.test(text)) return no('nothing eaten', 'Okay, I did not log anything.');
  // "remind me to take vitamin D after lunch": a meal-linked reminder needs no clock time
  const lead = REM_LEAD.exec(text);
  if (lead && REM_AI_RE.test(text)) return no('a repeat for the AI');
  if (lead && findMeal(text)) {
    if (COMPOUND_RE.test(text)) return no('more than one thing');
    const link = mealLinkOf(text, ctx.settings, ctx.now);
    const label = stripWhenBits(stripMeal(text.slice(lead[0].length)))
      .replace(/^to\s+/i, '')
      .trim();
    if (!link || !label) return no('reminder without a name');
    const days = /\bweekdays?\b/i.test(text) ? 'weekdays' : /\bweekends?\b/i.test(text) ? 'weekends' : 'daily';
    const p: Proposal = {
      cat: 'reminder',
      text: label.slice(0, REM_LABEL_MAX),
      time: mealPlannedHHMM(link, ctx.settings),
      repeat: days,
      replaces: '',
      remove: false,
      day: 'today',
      status: 'pending',
      meal: link,
    };
    return {
      sure: true,
      items: [p],
      reply:
        'I will remind you to ' +
        p.text +
        ' ' +
        mealGapText(link) +
        (days === 'daily' ? ' every day' : ' on ' + days) +
        '. Okay?',
    };
  }
  if (REL_RE.test(text)) return no('feeling or cause in the sentence');
  if (CMD_RE.test(text)) return no('a request to change something');
  if (DAYW_RE.test(text)) return no('other day');
  const times = findTimes(text);
  const distinct = Array.from(new Set(times.map((f) => f.time)));
  if (distinct.length > 1 || times.some((f) => f.ambiguous)) return no('time not clear');

  let m = REM_LEAD.exec(text);
  if (m) {
    if (COMPOUND_RE.test(text)) return no('more than one thing');
    if (!distinct.length) return no('reminder without a time');
    const label = stripWhenBits(text.slice(m[0].length)).replace(/^to\s+/i, '');
    if (!label) return no('reminder without a name');
    let p: Proposal = {
      cat: 'reminder',
      text: label.slice(0, REM_LABEL_MAX),
      time: distinct[0],
      repeat: DAILY_EDGE_RE.test(stripTimes(text.slice(m[0].length))) ? 'daily' : 'today',
      replaces: '',
      remove: false,
      day: 'today',
      status: 'pending',
    };
    p = nlpFix(p, text, 1, ctx.now);
    return { sure: true, items: [p], reply: 'I will remind you to ' + p.text + ' at ' + p.time + '. Okay?' };
  }
  m = TODO_LEAD.exec(text);
  if (m) {
    if (COMPOUND_RE.test(text) || NEG_RE.test(text)) return no('more than one thing');
    const label = stripWhenBits(text.slice(m[0].length));
    if (label.length < 3) return no('to-do without a name');
    let p: Proposal = {
      cat: 'todo',
      text: label.slice(0, TODO_TEXT_MAX),
      when: 'today',
      time: distinct[0] || '',
      day: 'today',
      status: 'pending',
    };
    p = nlpFix(p, text, 1, ctx.now);
    return { sure: true, items: [p], reply: 'I will add "' + p.text + '" to your to-dos. Okay?' };
  }

  if (NEG_RE.test(text)) return no('negation');
  const cats = matchedCats(text, ctx.st);
  if (cats.length !== 1) return no(cats.length ? 'more than one category' : 'no keyword matched');
  const cat = cats[0];
  if (FUTURE_RE.test(text) && !(cat === 'sleep' && /\bgoing to (?:sleep|bed)\b/i.test(text))) return no('not done yet');
  const def = findCategory(ctx.st, cat);
  if (!def || def.hidden) return no('hidden category');
  let body = text;
  if (cat === 'water') {
    const w = parseWaterAmount(text, ctx.settings);
    if (!w.ok) return no('water amount', waterAsk(w.why, w.ml));
    body = 'water ' + w.ml + 'ml';
    // "water 300 ml and chai": only the water part is added, and the rest is said, never dropped silently
    const left = text
      .split(PART_SPLIT_RE)
      .map((x) => x.trim())
      .filter(
        (x) => x && matchedCats(x, ctx.st).indexOf('water') < 0 && parseWaterAmount(x, ctx.settings).why === 'none',
      );
    if (left.length && ctx.hasAi) return no('more than one thing');
    if (left.length) {
      return {
        sure: true,
        items: [{ cat, text: body, time: distinct[0] || getCurrentHHMM(ctx.now), day: 'today', status: 'pending' }],
        reply:
          'I can only add the water part: "' +
          body +
          '". I did not add ' +
          left.map((x) => '"' + x + '"').join(', ') +
          '. Send it on its own line if you want it. Okay?',
      };
    }
  } else if (cat === 'weight') {
    const mw = /(\d{2,3}(?:\.\d+)?)\s*kg/i.exec(text);
    if (!mw || +mw[1] < 20 || +mw[1] > 300) return no('weight not clear');
  } else if (cat !== 'sleep') {
    body = stripWhenBits(text) || text;
  }
  const time = distinct[0] || getCurrentHHMM(ctx.now);
  return {
    sure: true,
    items: [{ cat, text: body, time, day: 'today', status: 'pending' }],
    reply: 'I will add "' + body + '" to ' + def.name + (distinct.length ? ' at ' + time : '') + '. Okay?',
  };
}
