// Favourite meals (Part B #2): save a meal once, log it again with one tap, most used first. Kept in the synced
// settings as `favMeals`; logging one adds a normal food entry.
import type { Settings } from '../storage/types';

export interface FavMeal {
  id: string;
  text: string;
  /** times logged from the favourite */
  n: number;
  /** last time it was logged (ms) */
  last: number;
}

export const FAV_MAX = 12;

export function favMeals(s: Settings): FavMeal[] {
  const a = Array.isArray(s.favMeals) ? (s.favMeals as FavMeal[]) : [];
  return a.filter((f) => f && typeof f.text === 'string' && f.text.trim());
}

/** Most used first, then the latest. */
export function favSorted(s: Settings): FavMeal[] {
  return favMeals(s)
    .slice()
    .sort((a, b) => (b.n || 0) - (a.n || 0) || (b.last || 0) - (a.last || 0));
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function isFav(s: Settings, text: string): boolean {
  return favMeals(s).some((f) => same(f.text, text));
}

/** Save a meal (no copy of one already saved; the oldest little-used one goes when the list is full). */
export function favAdd(s: Settings, text: string, nowMs: number): Settings {
  const t = text.trim().replace(/\s+/g, ' ');
  if (!t || isFav(s, t)) return s;
  let list = favMeals(s).concat({ id: 'f' + nowMs.toString(36), text: t, n: 0, last: nowMs });
  if (list.length > FAV_MAX) {
    const drop = list.slice(0, -1).sort((a, b) => (a.n || 0) - (b.n || 0) || (a.last || 0) - (b.last || 0))[0];
    list = list.filter((f) => f !== drop);
  }
  return { ...s, favMeals: list };
}

export function favRemove(s: Settings, id: string): Settings {
  return { ...s, favMeals: favMeals(s).filter((f) => f.id !== id) };
}

/** One more use of a favourite. */
export function favUsed(s: Settings, id: string, nowMs: number): Settings {
  return { ...s, favMeals: favMeals(s).map((f) => (f.id === id ? { ...f, n: (f.n || 0) + 1, last: nowMs } : f)) };
}
