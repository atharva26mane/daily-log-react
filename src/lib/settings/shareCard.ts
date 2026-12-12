// "Share my day as a picture": the numbers and words on the card. Ports `journey` and the text parts of `makeCard`
// (old index.html ~7505-7537). Drawing the canvas is UI (Phase 4).
import type { AllData, Entry } from '../storage/types';
import { shiftDateKey } from '../time/day';

const DAY_RX = /^\d{4}-\d{2}-\d{2}$/;

function dayEntries(data: AllData, k: string): readonly Entry[] {
  const v = data[k];
  return Array.isArray(v) ? v : [];
}

/** Days with at least one entry, and the streak ending today (or yesterday when today is empty). */
export function journey(data: AllData, todayKey: string): { days: number; streak: number } {
  let days = 0;
  let streak = 0;
  let k = todayKey;
  Object.keys(data || {}).forEach((d) => {
    if (DAY_RX.test(d) && dayEntries(data, d).length) days++;
  });
  if (!dayEntries(data, k).length) k = shiftDateKey(k, -1);
  while (dayEntries(data, k).length && streak < 3650) {
    streak++;
    k = shiftDateKey(k, -1);
  }
  return { days, streak };
}

export interface CardCat {
  id: string;
  name: string;
  hidden?: boolean;
}

export interface ShareCard {
  title: string;
  water: string;
  goal: string;
  /** Width of the water bar out of 840 (min 40), or 0 when nothing drunk. */
  bar: number;
  rows: [string, number][];
  empty: string | null;
  streak: string;
  days: string;
}

export const CARD_W = 1080;
export const CARD_H = 1350;

export function shareCard(input: {
  name: string | undefined;
  entries: readonly Entry[];
  waterMl: number;
  goal: number;
  cats: readonly CardCat[];
  journey: { days: number; streak: number };
}): ShareCard {
  const nm = (input.name || '').trim();
  const ml = input.waterMl;
  const pct = Math.max(0, Math.min(1, ml / Math.max(1, input.goal)));
  const rows: [string, number][] = [];
  input.cats.forEach((cat) => {
    if (cat.hidden || cat.id === 'water') return;
    const n = input.entries.filter((e) => e.cat === cat.id).length;
    if (n) rows.push([cat.name, n]);
  });
  const j = input.journey;
  return {
    title: nm ? nm + "'s day" : 'My day',
    water: String(ml),
    goal: ' / ' + input.goal + ' ml',
    bar: pct > 0 ? Math.max(40, 840 * pct) : 0,
    rows: rows.slice(0, 5),
    empty: rows.length ? null : 'Just getting started today.',
    // OLD-BUG: both branches of the old ternary say " day streak" (so "5 day streak", "1 day streak"). Kept.
    streak: j.streak + (j.streak === 1 ? ' day streak' : ' day streak'),
    days: j.days + (j.days === 1 ? ' day logged' : ' days logged'),
  };
}
