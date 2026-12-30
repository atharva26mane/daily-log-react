// Ask G: corrections and complaints about the cards just shown change those cards, never make new entries.
// "sorry 11 am as midday snack", "not lunch but snack", "make it 2", "no, coffee", "you are adding it as Lunch",
// "wrong". Pending cards change in place; a card that was already added changes its saved entry, with undo.
// A complaint is never saved as food or any entry. A question is asked at most once.
import type { Entry } from '../storage/types';
import {
  COMPLAINT_RE,
  FIX_LEAD_RE,
  MEAL_TAG_NAME,
  drinkOf,
  drinkText,
  mealByTime,
  mealNamedWrong,
  mealWord,
  setCups,
  t12h,
  timesIn,
  type MealTag,
} from './meals';
import type { AiWorld, ChatMsg, Proposal } from './types';

export const ASK_WHAT_MSG = 'What should I change: the time, the meal or the amount?';
export const ASK_MEAL_MSG = 'Which meal is it: breakfast, lunch, snack or dinner?';
export const KEPT_MSG = 'Okay, I kept it as it was.';

const NOT_ENTRY = new Set(['todo', 'reminder', 'plan', 'action']);
const isEntryCard = (p: Proposal) => !NOT_ENTRY.has(p.cat) && (p.status === 'pending' || p.status === 'added');

/** The last cards shown (within the last 6 messages), still waiting or just added. */
export function recentBatch(history: readonly ChatMsg[]): Proposal[] | null {
  for (let i = history.length - 1; i >= 0 && i >= history.length - 6; i--) {
    const m = history[i];
    if (m.role !== 'model' || !m.proposals || !m.proposals.length) continue;
    const cards = m.proposals.filter(isEntryCard);
    return cards.length ? cards : null;
  }
  return null;
}

/** Was this question already asked in the last few AI messages? Then it is not asked again. */
export function askedBefore(history: readonly ChatMsg[], q: string): boolean {
  const n = norm(q);
  return history
    .slice(-8)
    .some((m) => m.role === 'model' && (norm(m.text) === n || (n.length > 12 && norm(m.text).includes(n))));
}
const norm = (s: string) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const NOT_BUT_RE = /\bnot\s+(?:a\s+)?(?:breakfast|lunch|dinner|supper|snacks?)\s+but\b/i;
const MAKE_RE = /^\s*(?:make it|change it|change to|it was|it'?s)\b/i;
const COUNT_RE =
  /^\s*(?:make it|change it to|change to|it was|only|just|no,?)?\s*(\d{1,2})\s*(?:cups?|pieces?|plates?|idlis?)?\s*$/i;
const LEAD_RE =
  /^\s*(?:(?:sorry|sry|oops|ops|no|nope|nah|actually|wait|i said|i meant|make it|change it to|change it|change to|it was|it is|it'?s)\b[\s,.!:-]*)+/i;

export interface FixResult {
  reply: string;
  world: AiWorld;
  undos: { p: Proposal; undo: (w: AiWorld) => AiWorld }[];
}

type Change = { time?: string; meal?: MealTag; cups?: number; drink?: { name: string; caf: string } };

/** A correction or complaint about the cards just shown, handled here. Null when the message is not one. */
export function understandFix(text: string, history: readonly ChatMsg[], world: AiWorld): FixResult | null {
  const before = history.slice(0, -1); // this message is already in the history
  const cards = recentBatch(before);
  if (!cards) return null;
  const complaint = COMPLAINT_RE.test(text);
  if (!complaint && !FIX_LEAD_RE.test(text) && !NOT_BUT_RE.test(text) && !MAKE_RE.test(text)) return null;
  const settings = world.settings;
  const ask = (q: string): FixResult => ({ reply: askedBefore(before, q) ? KEPT_MSG : q, world, undos: [] });

  const ch: Change = {};
  const times = timesIn(text);
  const distinct = Array.from(new Set(times.map((f) => f.time)));
  if (distinct.length === 1) ch.time = distinct[0];
  const food = cards.filter((p) => p.cat === 'food' && !p.drink);
  const drinks = cards.filter((p) => !!p.drink);

  if (complaint) {
    const wrong = mealNamedWrong(text);
    if (wrong && food.length) {
      const now = labelOf(food[0], settings);
      if (now !== wrong) {
        return {
          reply: "It's set as " + MEAL_TAG_NAME[now] + ' at ' + t12h(food[0].time) + '. Nothing new was added.',
          world,
          undos: [],
        };
      }
      const want = lastSaidMeal(before, wrong);
      if (!want) return ask(ASK_MEAL_MSG);
      ch.meal = want;
    } else if (!ch.time) return ask(ASK_WHAT_MSG);
  } else {
    const m = mealWord(text);
    if (m) ch.meal = m;
  }
  if (!ch.time) {
    const c = COUNT_RE.exec(text);
    if (c) ch.cups = +c[1];
  }
  // only clock times are cut out here: a count ("no, 2 cups coffee") stays for the drink parse
  const rest = text
    .replace(LEAD_RE, '')
    .replace(/\b(?:at|by)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?\b|\b\d{1,2}[:.]\d{2}\s*(?:am|pm)?\b|\b\d{1,2}\s*(?:am|pm)\b/gi, ' ')
    .replace(/[^a-z0-9 ]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (rest && rest.split(' ').length <= 3) {
    const d = drinkOf(rest);
    if (d && drinks.length === 1 && d.caf) {
      if (d.name.toLowerCase() !== (drinks[0].drink || '').toLowerCase()) ch.drink = { name: d.name, caf: d.caf };
      if (d.counted) ch.cups = d.cups;
    }
  }
  if (ch.time === undefined && !ch.meal && ch.cups === undefined && !ch.drink) {
    // "sorry I forgot, also had a banana" is new food, not a correction
    if (/\b(had|ate|drank|also|and)\b/i.test(text)) return null;
    return ask(ASK_WHAT_MSG);
  }
  if (ch.cups !== undefined && !drinks.length && cards.length !== 1) return ask(ASK_WHAT_MSG);
  // "actually I had lunch at 2pm" after a water card is a new entry, not a new time for the water
  let target = cards;
  if (!complaint && ch.time) {
    const named = namedCards(text, cards, settings);
    if (named && !named.length) return null;
    if (named) target = named;
  }
  return apply(target, ch, world);
}

/** The cards a "had lunch" / "slept" sentence is about; null when it names nothing ("had it at 2"). */
function namedCards(text: string, cards: Proposal[], settings: AiWorld['settings']): Proposal[] | null {
  const m = /\b(had|ate|drank|took|did|slept|woke|walked|ran|went)\b(.*)/i.exec(text);
  if (!m) return null;
  const verb = m[1].toLowerCase();
  if (verb === 'slept' || verb === 'woke') return cards.filter((p) => p.cat === 'sleep');
  const words = (m[2].toLowerCase().match(/[a-z]{3,}/g) || []).filter(
    (w) => !/^(?:that|this|them|the|around|about|today|not|and|only|actually|instead|morning|evening|night)$/.test(w),
  );
  if (!words.length) return null;
  const meal = mealWord(m[2]);
  return cards.filter(
    (p) =>
      (!!meal && p.cat === 'food' && labelOf(p, settings) === meal) ||
      words.some((w) => p.cat === w || p.text.toLowerCase().includes(w)),
  );
}

/** The meal a food card shows. */
export function labelOf(p: Proposal, settings: AiWorld['settings']): MealTag {
  return p.mealTag || mealByTime(p.time, settings);
}

/** The meal the user named earlier in the chat, other than the wrong one. */
function lastSaidMeal(history: readonly ChatMsg[], wrong: MealTag): MealTag | null {
  for (let i = history.length - 1; i >= 0 && i >= history.length - 8; i--) {
    const m = history[i];
    if (m.role !== 'user' || COMPLAINT_RE.test(m.text)) continue;
    const w = mealWord(m.text);
    if (w && w !== wrong) return w;
  }
  return null;
}

function apply(cards: Proposal[], ch: Change, world: AiWorld): FixResult {
  let w = world;
  const undos: FixResult['undos'] = [];
  const drinks = cards.filter((p) => !!p.drink);
  cards.forEach((p) => {
    const old = { ...p };
    if (ch.time) {
      p.time = ch.time;
      p.guess = false;
    }
    if (ch.meal && p.cat === 'food' && !p.drink) p.mealTag = ch.meal;
    if (ch.drink && p.drink) {
      p.drink = ch.drink.name;
      p.caf = ch.drink.caf;
      p.text = drinkText(p.drink, p.cups || 1);
    }
    if (ch.cups !== undefined) {
      if (p.drink && drinks.length === 1) setCups(p, ch.cups);
      else if (!drinks.length && cards.length === 1)
        p.text = /^\d+\s/.test(p.text) ? p.text.replace(/^\d+/, String(ch.cups)) : ch.cups + ' ' + p.text;
    }
    if (p.status !== 'added' || !p.entryId || !p.entryKey) return;
    const key = p.entryKey;
    const list = Array.isArray(w.data[key]) ? w.data[key] : [];
    const at = list.findIndex((e) => e.id === p.entryId);
    if (at < 0) return;
    const prev = list[at];
    // only what the correction changed: the entry may have been edited by hand since the card was added
    const next: Entry = { ...prev };
    if (ch.time) next.time = p.time;
    if (p.text !== old.text) next.text = p.text;
    if (ch.drink && p.caf) next.caf = p.caf;
    if (ch.meal && p.mealTag && p.cat === 'food' && !p.drink) next.meal = p.mealTag;
    w = { ...w, data: { ...w.data, [key]: list.map((e, i) => (i === at ? next : e)) } };
    const undo = (wx: AiWorld): AiWorld => {
      const l = Array.isArray(wx.data[key]) ? wx.data[key] : [];
      Object.assign(p, old, { status: 'added' });
      return { ...wx, data: { ...wx.data, [key]: l.map((e) => (e.id === prev.id ? prev : e)) } };
    };
    // the undo bar's own card, so undoing marks this one and leaves the real card as added
    const marker: Proposal = {
      cat: 'action',
      title: 'changed ' + p.text,
      text: '',
      time: '',
      day: 'today',
      status: 'added',
    };
    undos.push({ p: marker, undo });
  });
  return { reply: replyFor(cards, ch), world: w, undos };
}

function replyFor(cards: Proposal[], ch: Change): string {
  const bits: string[] = [];
  if (ch.meal) bits.push(MEAL_TAG_NAME[ch.meal]);
  if (ch.drink) bits.push(ch.drink.name);
  if (ch.cups !== undefined) {
    const d = cards.find((p) => p.drink);
    bits.push(d ? ch.cups + (ch.cups === 1 ? ' cup' : ' cups') : cards[0].text);
  }
  const at = ch.time ? ' at ' + t12h(ch.time) : '';
  return (bits.length ? 'Changed to ' + bits.join(', ') + at : 'Changed the time to ' + t12h(ch.time)) + '.';
}
