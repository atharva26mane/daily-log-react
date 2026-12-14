// The + sheet's tiles (ask "Simpler screens and More tab", part 5): logging only. The user picks which tiles show
// and their order (Edit); the rest sit under a "More" row. Saved in the synced settings as `plusTiles`.
import type { IconName } from '../../components/kit';
import type { Settings } from '../storage/types';

export const PLUS_TILES = [
  'water',
  'entry',
  'todo',
  'reminder',
  'checkin',
  'caffeine',
  'meds',
  'habits',
  'weight',
] as const;
export type PlusTileId = (typeof PLUS_TILES)[number];

/** [label, icon, colour token] of each tile. */
export const PLUS_TILE_LOOK: Record<PlusTileId, readonly [string, IconName, string]> = {
  water: ['Water', 'drop', 'var(--cat-water)'],
  entry: ['Entry', 'edit', 'var(--accent)'],
  todo: ['To-do', 'list', 'var(--cat-move)'],
  reminder: ['Reminder', 'bell', 'var(--cat-food)'],
  checkin: ['Check-in', 'check', 'var(--cat-mood)'],
  caffeine: ['Caffeine', 'coffee', 'var(--cat-food)'],
  meds: ['Medicines', 'pill', 'var(--cat-meds)'],
  habits: ['Habits', 'star', 'var(--accent)'],
  weight: ['Weight', 'scale', 'var(--cat-body)'],
};

/** Shown by default: two rows of three. The rest start under More. */
export const PLUS_DEFAULT_SHOWN: readonly PlusTileId[] = ['water', 'entry', 'todo', 'reminder', 'checkin', 'caffeine'];

export interface PlusLayout {
  /** All tiles, in the user's order. */
  order: PlusTileId[];
  /** The tiles in the grid; the others go under More. */
  shown: PlusTileId[];
}

function isTile(x: unknown): x is PlusTileId {
  return typeof x === 'string' && (PLUS_TILES as readonly string[]).includes(x);
}

/** The saved layout, cleaned: known tiles only, no repeats, missing ones added at the end of the order. */
export function plusLayout(s: Settings | null | undefined): PlusLayout {
  const raw = (s && (s.plusTiles as { order?: unknown; shown?: unknown } | undefined)) || null;
  const order: PlusTileId[] = [];
  if (raw && Array.isArray(raw.order)) for (const x of raw.order) if (isTile(x) && !order.includes(x)) order.push(x);
  for (const t of PLUS_TILES) if (!order.includes(t)) order.push(t);
  let shown: PlusTileId[];
  if (raw && Array.isArray(raw.shown)) shown = order.filter((t) => (raw.shown as unknown[]).includes(t));
  else shown = order.filter((t) => PLUS_DEFAULT_SHOWN.includes(t));
  return { order, shown };
}

/** Tiles in the grid, in order, and those under More, in order. */
export function plusSplit(l: PlusLayout): { grid: PlusTileId[]; more: PlusTileId[] } {
  return { grid: l.order.filter((t) => l.shown.includes(t)), more: l.order.filter((t) => !l.shown.includes(t)) };
}

export function movePlusTile(l: PlusLayout, id: PlusTileId, dir: -1 | 1): PlusLayout {
  const i = l.order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= l.order.length) return l;
  const order = l.order.slice();
  [order[i], order[j]] = [order[j], order[i]];
  return { order, shown: order.filter((t) => l.shown.includes(t)) };
}

export function showPlusTile(l: PlusLayout, id: PlusTileId, on: boolean): PlusLayout {
  const set = new Set(l.shown);
  if (on) set.add(id);
  else set.delete(id);
  return { order: l.order.slice(), shown: l.order.filter((t) => set.has(t)) };
}

export function isDefaultPlus(l: PlusLayout): boolean {
  const d = plusLayout({});
  return l.order.join() === d.order.join() && l.shown.join() === d.shown.join();
}
