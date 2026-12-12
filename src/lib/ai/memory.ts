// What the AI remembers about the user, and the Open buttons it may show.
// Ported from the old index.html `BAD`, `mem`, `__memAdd`, `__memCtx`, `OL`, `__openLabel` (~8423-8448).
import type { Settings } from '../storage/types';

/** Facts that are never kept. */
export const MEM_BAD =
  /diagnos|disease|cancer|diabet|\bhiv\b|depress|anxiety|suicid|password|\botp\b|aadhaar|passport|card number|salary|loan|debt|pregnan|therapy|medication for/i;
export const MEM_MAX = 20;

const mem = (s: Settings): string[] => (Array.isArray(s.aiNotes) ? s.aiNotes : []);

/** Old __memAdd: keep 4-80 letter facts, no duplicates (any case), at most 20 (oldest dropped). */
export function memAdd(settings: Settings, arr: unknown): { settings: Settings; added: string[] } {
  const added: string[] = [];
  if (!Array.isArray(arr)) return { settings, added };
  const a = mem(settings).slice();
  arr.forEach((v) => {
    const x = String(v || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 80);
    if (x.length < 4 || MEM_BAD.test(x)) return;
    if (a.some((y) => y.toLowerCase() === x.toLowerCase())) return;
    a.push(x);
    if (a.length > MEM_MAX) a.shift();
    added.push(x);
  });
  return { settings: added.length ? { ...settings, aiNotes: a } : settings, added };
}

export function memCtx(settings: Settings): string {
  const a = mem(settings);
  return a.length ? 'WHAT THE USER TOLD YOU BEFORE (use it, do not repeat it back): ' + a.join('; ') + '.' : '';
}

/** Settings row value: "Nothing yet", "1 thing", "3 things". */
export function memCountText(settings: Settings): string {
  const n = mem(settings).length;
  return n ? n + (n === 1 ? ' thing' : ' things') : 'Nothing yet';
}

/** Small line under an AI message when it noted something. */
export const notedText = (noted: readonly string[]): string =>
  'Noted: ' + noted.join('; ') + '. You can change this in Settings.';

/** Buttons the AI can show, and their words. */
export const OPEN_LABELS: Readonly<Record<string, string>> = {
  todo: 'Open my to-dos',
  plans: 'Open Plans',
  reminders: 'Open Reminders',
  leaderboard: 'Open the leaderboard',
  settings: 'Open Settings',
  water: 'Go to the water card',
  waterplan: 'Open my water plan',
  bottle: 'Open my bottle size',
  snippets: 'Open Snippets',
};
export const openLabel = (k: string): string =>
  Object.prototype.hasOwnProperty.call(OPEN_LABELS, k) ? OPEN_LABELS[k] : '';
