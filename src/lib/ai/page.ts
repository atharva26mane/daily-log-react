// Small text rules of the AI page (logic only; the drawing is Phase 4).
// Ported from the old index.html: v2 `START` starters and `speakNew` text (~12228-12258),
// v3 `hello` (~12558), `t12`, `meal`, `chips` (~12585-12587), `maybeAuto` decision (~12653),
// the card state labels and `propTextHtml` split (~4519-4575) and the status line (`aiPageSync`).
import type { ChatMsg, Proposal } from './types';
import { extractWaterMl } from './water';

/** Starter buttons: [icon, title, sub line, text sent ('' = put "I had " in the box)]. */
export const START: readonly (readonly [string, string, string, string])[] = [
  ['sun', 'Plan my day', 'To-dos for today', 'Make me a to-do list for today with times'],
  [
    'repeat',
    'Daily routine',
    'To-dos that come back every day',
    'Make me a daily routine: to-dos I should do every day',
  ],
  ['plate', 'Log a meal', 'Tell me what you ate', ''],
  ['drop', 'My water', 'How am I doing today?', 'How is my plan today?'],
];
export const START_PREFILL = 'I had ';

/** Read aloud: at most 400 letters, rate 1.02. */
export const SPEAK_MAX = 400;
export const SPEAK_RATE = 1.02;
export const speakText = (text: unknown): string => String(text).slice(0, SPEAK_MAX);

/** Greeting in the middle of an empty chat. */
export function hello(now: Date, name: string | undefined, planMode: boolean): { h: string; p: string } {
  const h = now.getHours();
  const nm = (name || '').trim();
  const g = h < 4 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return {
    h: g + (nm ? ', ' + nm : ''),
    p: planMode ? 'Tell me a big goal, and I will plan the steps.' : 'What happened today?',
  };
}

/** "13:05" -> "1:05 pm"; '' when not a time. */
export function t12(t: unknown): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ''));
  if (!m) return '';
  const h = +m[1];
  return (h % 12 || 12) + ':' + m[2] + ' ' + (h < 12 ? 'am' : 'pm');
}

/** Meal name for a food card by its hour (no time: the hour now). */
export function meal(t: unknown, now: Date): string {
  let h = +String(t || '').split(':')[0];
  if (isNaN(h)) h = now.getHours();
  return h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 19 ? 'Snack' : 'Dinner';
}

/** Food card chips: split on , + & and with; at most 6. */
export function chips(text: unknown): string[] {
  return String(text || '')
    .split(/\s*(?:,|\+|&|\band\b|\bwith\b)\s*/i)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 6);
}

/** "2500 ml → 3000 ml" is drawn as old / arrow / new. */
export function propTextParts(p: Pick<Proposal, 'cat' | 'text'>): [string, string] | null {
  const parts = p.cat === 'action' ? String(p.text).split(' → ') : [];
  return parts.length === 2 ? [parts[0], parts[1]] : null;
}

/** The small state word on a card that is no longer pending. */
export function propStateLabel(p: Pick<Proposal, 'cat' | 'status'>): string {
  return p.status === 'added'
    ? p.cat === 'action'
      ? '✓ Done'
      : '✓ Added'
    : p.status === 'skipped'
      ? 'Skipped'
      : p.status === 'undone'
        ? 'Undone'
        : p.status === 'refused'
          ? 'Not done'
          : 'Replaced';
}

/** Hint under a list of cards. */
export function propListHint(props: readonly Proposal[]): string {
  if (props.some((p) => p.status === 'pending' && p.cat !== 'action')) return 'Tap a line to fix it before adding.';
  return props.some((p) => p.status === 'pending') ? 'Nothing changes until you tap Apply.' : '';
}

/** The status line under the mascot. */
export function statusLine(busy: boolean, happy: boolean, history: readonly ChatMsg[]): string {
  const pend = history.some((m) => (m.proposals || []).some((p) => p.status === 'pending'));
  return busy ? 'Thinking...' : happy ? 'Done ✓' : pend ? 'Tap Apply or Skip' : 'Ready when you are';
}

/** Save water right away: wait this long, then 5 seconds to undo. */
export const AUTO_WATER_DELAY_MS = 650;
export const AUTO_WATER_UNDO_MS = 5000;
export const AUTO_UNDO_TOAST = 'Undone. Nothing was saved.';

/** Is this new AI message one where the single water card is saved by itself? (old maybeAuto checks) */
export function shouldAutoWater(
  m: ChatMsg | undefined,
  o: { autoOn: boolean; chatOpen: boolean; pastDay: boolean; busy: boolean },
): boolean {
  if (!m || m.role !== 'model' || o.busy) return false;
  if (!o.autoOn || !o.chatOpen || o.pastDay) return false;
  const P = m.proposals || [];
  return P.length === 1 && P[0].cat === 'water' && P[0].status === 'pending' && P[0].day !== 'yesterday';
}
/** Old autoOn: on unless the setting is false. */
export const autoWaterOn = (aiAutoWater: unknown): boolean => aiAutoWater !== false;
/** The AI text is replaced by this once the water was saved. */
export function autoWaterText(p: Pick<Proposal, 'text'> | undefined): string {
  const ml = extractWaterMl(p ? p.text : '') || 0;
  return 'Saved ' + Math.round(ml).toLocaleString('en-IN') + ' ml of water.';
}
