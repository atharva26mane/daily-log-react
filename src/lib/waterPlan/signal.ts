// "Track signal" sheet: urine colour, body, mood and cravings -> water plan signals, one diary entry
// and quick tips. Pure logic only.
// Port of the old block `track-signal` (index.html ~12954-13116): URINE, URINE_TO_PLAN, BODY, MIND,
// MOODS, count, words, tips, planLine, result title, bar text, save (signal mapping + entry), askAi message.
import { C } from '../../design/jsPalette';
import type { Entry, Settings } from '../storage/types';
import { getTodayKey, pad2, type DayKey } from '../time/day';
import type { RandFn } from '../water/quick';
import { setSignal } from './v2/ui';
import type { Wp2PlanOn } from './v2/engine';

/** [colour, name] from clear to brown. */
export const URINE: readonly (readonly [string, string])[] = [
  [C.c_f4f6f1, 'Clear'],
  [C.c_f6f0c4, 'Pale straw'],
  [C.c_f1e38a, 'Light yellow'],
  [C.c_ecd25a, 'Yellow'],
  [C.c_e2b93a, 'Dark yellow'],
  [C.c_d39a24, 'Amber'],
  [C.c_b8761d, 'Honey'],
  [C.c_8a5418, 'Brown'],
];
/** Urine colour (8 steps) -> the plan's urine signal (4 steps). */
export const URINE_TO_PLAN: readonly number[] = [0, 0, 1, 1, 2, 3, 3, 3];

/** id, label, choices (index = level), words used in the saved entry */
export type SigRowDef = readonly [string, string, readonly string[], readonly string[]];
export const BODY: readonly SigRowDef[] = [
  ['thirst', 'Thirst', ['No', 'A bit', 'Very'], ['', 'a bit thirsty', 'very thirsty']],
  ['headache', 'Headache', ['No', 'Mild', 'Strong'], ['', 'mild headache', 'strong headache']],
  ['tired', 'Tired, fatigue', ['No', 'A bit', 'Very'], ['', 'a bit tired', 'very tired']],
  ['weak', 'Weakness', ['No', 'A bit', 'Very'], ['', 'a bit weak', 'very weak']],
  ['lips', 'Dry lips or mouth', ['No', 'Yes'], ['', 'dry lips']],
  ['sweat', 'Sweating', ['Little', 'Some', 'A lot'], ['', 'some sweating', 'sweating a lot']],
  ['dizzy', 'Dizzy', ['No', 'Yes'], ['', 'dizzy']],
  ['cramps', 'Muscle cramps', ['No', 'Yes'], ['', 'muscle cramps']],
];
export const MIND: readonly SigRowDef[] = [
  ['stress', 'Stress', ['Low', 'Some', 'High'], ['', 'some stress', 'high stress']],
  ['sweet', 'Sweet craving', ['No', 'A bit', 'Strong'], ['', 'a bit of a sweet craving', 'strong sweet craving']],
  ['salty', 'Salty craving', ['No', 'Yes'], ['', 'salty craving']],
  ['hunger', 'Hunger', ['No', 'A bit', 'Very'], ['', 'a bit hungry', 'very hungry']],
];
export const MOODS: readonly (readonly [string, string])[] = [
  ['😞', 'Low'],
  ['😕', 'Meh'],
  ['🙂', 'Okay'],
  ['😊', 'Good'],
  ['😄', 'Great'],
];

export const SIGNAL_LEAD =
  'How are you right now? Tap only what you notice. The water plan changes with it, and you get tips straight away.';
export const URINE_SKIP_NOTE = 'Skip it if you have not been since the last time.';
export const NOTE_PLACEHOLDER = 'For example: ate late, long screen day';
export const NOTE_MAX = 300;

/** The answers on the sheet: level per row id (urine, mood and the BODY/MIND ids), plus a note. */
export type SignalAnswers = { note?: string } & { [k: string]: number | null | string | undefined };

function lv(A: SignalAnswers, k: string): number | null {
  const v = A[k];
  return typeof v === 'number' ? v : null;
}

/** Tapping the chosen choice again clears it. Returns a new answers object. */
export function toggleAnswer(A: SignalAnswers, k: string, v: number): SignalAnswers {
  return { ...A, [k]: A[k] === v ? null : v };
}

/** A chosen choice above 0 is shown warm, except for sweat. */
export function segClass(A: SignalAnswers, k: string, i: number): string {
  const on = A[k] === i;
  return on ? 'on' + (i > 0 && k !== 'sweat' ? ' warm' : '') : '';
}

/** How many things are marked (the note counts as one). */
export function count(A: SignalAnswers): number {
  return Object.keys(A).filter((k) => k !== 'note' && A[k] != null).length + (A.note ? 1 : 0);
}

/** The words for the saved entry, in sheet order. */
export function words(A: SignalAnswers): string[] {
  const w: string[] = [];
  const u = lv(A, 'urine');
  if (u != null) w.push('urine ' + URINE[u][1].toLowerCase());
  BODY.concat(MIND).forEach((r) => {
    const v = lv(A, r[0]);
    if (v != null && r[3][v]) w.push(r[3][v]);
  });
  const m = lv(A, 'mood');
  if (m != null) w.push('mood ' + MOODS[m][1].toLowerCase());
  return w;
}

/** The urine line under the drops: "<b>Amber.</b>" as {bold} or the skip hint. */
export function urineNote(A: SignalAnswers): { bold: string } | { text: string } {
  const u = lv(A, 'urine');
  return u != null ? { bold: URINE[u][1] + '.' } : { text: URINE_SKIP_NOTE };
}

/** Quick tips from simple rules: [dot colour, text]. The AI can say more. */
export function tips(A: SignalAnswers): [string, string][] {
  const t: [string, string][] = [];
  const u = lv(A, 'urine');
  const g = (k: string): number => lv(A, k) || 0;
  if (u != null && u <= 1)
    t.push([C.c_4f9db8, 'Your urine is clear, so you are well hydrated. The water plan eases off a little.']);
  else if (u === 7)
    t.push([
      C.c_b4552d,
      'Your urine is very dark. Drink water now and keep sipping. If it stays this dark, check with a doctor.',
    ]);
  else if (u != null && u >= 4)
    t.push([C.c_e07a2c, 'Your urine is dark. Drink a glass of water now; the plan adds water for the next few hours.']);
  else if (g('thirst') === 2 || g('lips'))
    t.push([C.c_e07a2c, 'Have a glass of water now. The plan adds a little to the next sips.']);
  if (g('headache'))
    t.push([
      C.c_b4552d,
      'A headache often comes with low water, little sleep or a long screen stretch. Drink water and rest your eyes for a few minutes.' +
        (g('headache') === 2 ? ' If it is strong or keeps coming back, check with a doctor.' : ''),
    ]);
  if (g('dizzy'))
    t.push([
      C.c_b4552d,
      'Sit or lie down until the dizziness passes, then sip water. If it keeps happening, check with a doctor.',
    ]);
  if (g('tired') || g('weak'))
    t.push([
      C.c_4b3d8f,
      'For tiredness: water first, then a small snack with some protein, like nuts, curd or an egg. A 10 minute walk in daylight helps too.',
    ]);
  if (g('sweat') === 2)
    t.push([
      C.c_1f5f80,
      'You lost water by sweating. The plan adds some water; a pinch of salt or an electrolyte drink helps you hold it.',
    ]);
  if (g('cramps'))
    t.push([
      C.c_1f5f80,
      'Cramps can come with low water or salt after sweating. Stretch gently and drink water with a pinch of salt.',
    ]);
  if (g('sweet'))
    t.push([
      C.c_8a2d50,
      'Sweet cravings often come with tiredness or a long gap since the last meal. Try fruit, dates, curd or nuts first.',
    ]);
  if (g('salty') && g('sweat') < 2)
    t.push([C.c_1f5f80, 'A salty craving can mean you need water. Have a glass first.']);
  if (g('hunger') === 2) t.push([C.c_2d6a3e, 'Have a proper meal or a snack with protein soon.']);
  if (g('stress') === 2)
    t.push([C.c_4b3d8f, 'Take five slow breaths, out longer than in, or step outside for a few minutes.']);
  const m = lv(A, 'mood');
  if (m != null && m <= 1)
    t.push([C.c_4b3d8f, 'Low days happen. A short walk outside or a message to a friend can lift it a little.']);
  if (!t.length) t.push([C.c_1d6a33, 'All looks fine. Keep going as planned.']);
  return t;
}

/**
 * The "Water plan" card after saving: "Next: 150 ml at 10:00 am". Empty when there is no next sip.
 * OLD-BUG: the old code made a Date from `P.next.at`, which is day minutes, not ms, so the clock
 * shown is the time of that many ms after 1970 (local zone), not the sip time. Ported as is.
 */
export function planLine(P: Wp2PlanOn | null, nowMs: number): { title: string; sub: string } | null {
  if (!P || !P.next) return null;
  const d = new Date(P.next.at || nowMs);
  const at = P.next.now
    ? 'now'
    : 'at ' +
      (d.getHours() % 12 || 12) +
      ':' +
      String(d.getMinutes()).padStart(2, '0') +
      (d.getHours() < 12 ? ' am' : ' pm');
  return { title: 'Next: ' + P.next.ml + ' ml ' + at, sub: 'The plan now uses what you just tracked.' };
}

/** The big "Saved" line: the words, first letter upper case, or "Your note". */
export function resultTitle(w: readonly string[]): string {
  return w.length ? w.join(', ').replace(/^./, (c) => c.toUpperCase()) : 'Your note';
}

/** The bottom button on the form: "Save 3 signals" (disabled at 0: "Tap what you notice"). */
export function saveButton(A: SignalAnswers): { label: string; disabled: boolean } {
  const n = count(A);
  return { label: n ? 'Save ' + n + (n === 1 ? ' signal' : ' signals') : 'Tap what you notice', disabled: !n };
}

/** The water plan signals a save sets, in the old order: [kind, v]. */
export function planSignals(A: SignalAnswers): [string, number][] {
  const out: [string, number][] = [];
  const u = lv(A, 'urine');
  if (u != null) out.push(['urine', URINE_TO_PLAN[u]]);
  const th = lv(A, 'thirst');
  if (th != null) out.push(['thirst', th]);
  const h = lv(A, 'headache');
  if (h != null) out.push(['headache', h ? 1 : 0]);
  const ti = lv(A, 'tired');
  const we = lv(A, 'weak');
  if (ti != null || we != null) out.push(['tired', ti || we ? 1 : 0]);
  const li = lv(A, 'lips');
  if (li != null) out.push(['lips', li]);
  const sw = lv(A, 'sweat');
  if (sw != null) out.push(['sweat', sw]);
  return out;
}

/** The diary entry text: "Signal: amber urine, ... . note". */
export function entryText(A: SignalAnswers): string {
  const w = words(A);
  return 'Signal: ' + (w.length ? w.join(', ') : '') + (A.note ? (w.length ? '. ' : '') + A.note : '');
}

export interface SignalSave {
  settings: Settings;
  key: DayKey;
  entry: Entry;
  words: string[];
}
/** Old `save()`: set the plan signals and make one diary entry (cat symptoms, signal: true). Null when nothing is marked. */
export function saveSignals(
  settings: Settings,
  A: SignalAnswers,
  now: Date,
  rand: RandFn = Math.random,
): SignalSave | null {
  if (!count(A)) return null;
  const ms = now.getTime();
  let s = settings;
  planSignals(A).forEach(([k, v]) => {
    s = setSignal(s, k, v, ms);
  });
  const entry: Entry = {
    id: ms + '-sig' + rand().toString(36).slice(2, 5),
    text: entryText(A),
    cat: 'symptoms',
    time: pad2(now.getHours()) + ':' + pad2(now.getMinutes()),
    createdAt: ms,
    signal: true,
  };
  // a urine colour makes it a bathroom visit too (4 levels, urine.ts), so the bottle and plan rules see it
  const u = lv(A, 'urine');
  if (u != null) entry.urine = URINE_TO_PLAN[u];
  return { settings: s, key: getTodayKey(now), entry, words: words(A) };
}
/** The chat message "Ask AI" sends. */
export function askAiMessage(w: readonly string[], note: string): string {
  return (
    'Track signal right now: ' +
    (w.length ? w.join(', ') : 'nothing marked') +
    (note ? '. Note: ' + note : '') +
    '. What should I do in the next hour? Keep it short.'
  );
}

export const SHEET_CARD = {
  title: 'Track signal',
  sub: 'Urine, headache, tiredness, mood, cravings. Get tips right away.',
} as const;
