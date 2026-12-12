// The category cards of the today page. Ports the cards part of `renderMain` (old index.html ~4950-5035):
// one card per category with entries (water shows its total, gudlax shows "Last night: ..." from yesterday),
// the long water list that folds to the last 3, the empty day text and the "Add to another category" chips.
// Pure: the page draws it.
import type { CategoryState } from '../categories/categories';
import { FALLBACK_CAT_COLOR } from '../categories/base';
import type { AllData, Entry } from '../storage/types';
import { shiftDateKey, sortEntries } from '../time/day';
import { getWaterTotal } from '../water/amount';

export interface DayCard {
  id: string;
  name: string;
  color: string;
  /** "1250 ml" on the water card, else null. */
  total: string | null;
  /** "Last night: ..." on the gudlax card, else null. */
  note: string | null;
  /** All entries of the category, sorted. */
  count: number;
  /** The rows shown. */
  rows: Entry[];
  /** The water fold button: "Show N earlier" (data-more="water") / "Show less" (data-more="water-hide"). */
  more: { label: string; more: 'water' | 'water-hide' } | null;
}

export interface DayCardsView {
  /** No entries this day: today -> the "A fresh day" block with two buttons; past -> plain text. */
  empty: null | 'today' | 'past';
  cards: DayCard[];
  /** Visible categories without entries (water never). */
  chips: { id: string; name: string; color: string }[];
  waterTotal: number;
}

export const EMPTY_PAST = 'Nothing was logged on this day.';

function dayList(data: AllData, key: string): Entry[] {
  const v = data[key];
  return Array.isArray(v) ? v : [];
}

/**
 * @param waterOpenKey the day whose long water list is open (old `window.__waterOpen`), or null
 */
export function dayCards(
  data: AllData,
  key: string,
  st: CategoryState,
  viewingPastDay: boolean,
  waterOpenKey: string | null,
): DayCardsView {
  const entries = sortEntries(dayList(data, key));
  const waterTotal = getWaterTotal(entries);
  const yGud = sortEntries(dayList(data, shiftDateKey(key, -1)).filter((e) => e.cat === 'gudlax'));
  const cards: DayCard[] = [];
  const chips: DayCardsView['chips'] = [];
  for (const cat of st.categories) {
    const catEntries = entries.filter((e) => e.cat === cat.id);
    const hasYesterday = cat.id === 'gudlax' && yGud.length > 0;
    const color = st.colors[cat.id] || FALLBACK_CAT_COLOR;
    if (catEntries.length === 0 && !hasYesterday) {
      if (cat.id !== 'water' && !cat.hidden) chips.push({ id: cat.id, name: cat.name, color });
      continue;
    }
    const long = cat.id === 'water' && catEntries.length > 4;
    const collapse = long && waterOpenKey !== key;
    cards.push({
      id: cat.id,
      name: cat.name,
      color,
      total: cat.id === 'water' ? waterTotal + ' ml' : null,
      note: hasYesterday ? 'Last night: ' + yGud.map((e) => e.text + ' at ' + e.time).join(', ') : null,
      count: catEntries.length,
      rows: collapse ? catEntries.slice(-3) : catEntries,
      more: collapse
        ? { label: 'Show ' + (catEntries.length - 3) + ' earlier', more: 'water' }
        : long
          ? { label: 'Show less', more: 'water-hide' }
          : null,
    });
  }
  return { empty: entries.length === 0 ? (viewingPastDay ? 'past' : 'today') : null, cards, chips, waterTotal };
}

/** New open state after a fold button (old: `__waterOpen = more === 'water' ? activeDateKey : null`). */
export function waterOpenAfter(more: string, key: string): string | null {
  return more === 'water' ? key : null;
}

/** Ids that are new since the last draw of the same day (they slide in), or null when nothing should animate. */
export function freshIds(seen: readonly string[] | null, ids: readonly string[]): string[] | null {
  if (seen === null) return null;
  const fresh = ids.filter((id) => seen.indexOf(id) < 0);
  return fresh.length && fresh.length <= 3 ? fresh : null;
}

/** Swipe on an entry row: max 150 px either way, armed past 88 px. */
export const SWIPE_MAX = 150;
export const SWIPE_ARM = 88;
export function swipeClamp(dx: number): number {
  return Math.max(-SWIPE_MAX, Math.min(SWIPE_MAX, dx));
}
export function swipeAction(dx: number): 'del' | 'edit' | null {
  return Math.abs(dx) > SWIPE_ARM ? (dx < 0 ? 'del' : 'edit') : null;
}
export const UNDO_MS = 5000;
