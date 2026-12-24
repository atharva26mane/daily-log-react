// The look of the app: "worlds" (the living worlds, one tall moving scene per world) or "classic" (the design before
// it, kept whole as the way back). Saved on this phone (KEYS.look); nothing in the diary or the cloud depends on it.
export type Look = 'worlds' | 'classic';

export const WORLD_IDS = ['forest', 'volcano', 'himalaya', 'ocean', 'monsoon'] as const;
export type WorldId = (typeof WORLD_IDS)[number];

export const WORLD_OPTIONS: ReadonlyArray<{ id: WorldId; name: string; sub: string; water: string }> = [
  { id: 'forest', name: 'Forest to Shore', sub: 'Pines, roots and a beach', water: 'Your water raises the tide' },
  { id: 'volcano', name: 'Volcano to Foundry', sub: 'Lava down into the earth', water: 'Your water cools the steel' },
  { id: 'himalaya', name: 'Stars to Rooftop', sub: 'Space, mountains and a village', water: 'Your water flies the kite' },
  { id: 'ocean', name: 'Ocean Depth', sub: 'From a small boat to the sea floor', water: 'Your water dives deeper' },
  { id: 'monsoon', name: 'Monsoon Ghats', sub: 'Rain, waterfalls and a local train', water: 'Your water fills the dam' },
];

/** New look unless the previous design was chosen. */
export function lookOf(raw: string | null | undefined): Look {
  return raw === 'classic' ? 'classic' : 'worlds';
}
/** The world for a stored theme name (the theme key holds it; the classic design shows Forest for the two new ones). */
export function worldOf(raw: string | null | undefined): WorldId {
  return (WORLD_IDS as readonly string[]).includes(raw || '') ? (raw as WorldId) : 'forest';
}
export function worldName(id: WorldId): string {
  return WORLD_OPTIONS.find((w) => w.id === id)!.name;
}
