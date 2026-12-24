// The look of the app: "worlds" (the living worlds, one tall moving scene per world) or "classic" (the design before
// it, kept whole as the way back). Saved on this phone (KEYS.look); nothing in the diary or the cloud depends on it.
export type Look = 'worlds' | 'classic';

export const WORLD_IDS = ['forest', 'volcano', 'himalaya', 'ocean', 'monsoon'] as const;
export type WorldId = (typeof WORLD_IDS)[number];

export const WORLD_OPTIONS: ReadonlyArray<{ id: WorldId; name: string; sub: string; water: string }> = [
  { id: 'forest', name: 'Forest to Shore', sub: 'Pines, roots and a beach', water: 'Your water raises the tide' },
  { id: 'volcano', name: 'Volcano to Foundry', sub: 'Lava down into the earth', water: 'Your water cools the steel' },
  {
    id: 'himalaya',
    name: 'Stars to Rooftop',
    sub: 'Space, mountains and a village',
    water: 'Your water flies the kite',
  },
  { id: 'ocean', name: 'Ocean Depth', sub: 'From a small boat to the sea floor', water: 'Your water dives deeper' },
  {
    id: 'monsoon',
    name: 'Monsoon Ghats',
    sub: 'Rain, waterfalls and a local train',
    water: 'Your water fills the dam',
  },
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

/** The two designs as Settings and the AI name them. */
export const DESIGN_OPTIONS: ReadonlyArray<{ id: Look; name: string }> = [
  { id: 'worlds', name: 'New worlds' },
  { id: 'classic', name: 'Previous design' },
];
export const DESIGN_NOTE = 'Changes only how the app looks. Your diary, reminders and sync stay the same.';
export const DESIGN_CRASH_NOTE =
  'The new worlds had a problem, so the previous design is showing for now. Tap New worlds to try again, or Previous design to keep this one.';
/** Everything a person may type in the Settings search to find the switch. */
export const DESIGN_WORDS = 'design look style new worlds previous design old design old look classic go back';

export const NEW_LOOK_NOTICE = 'New look. You can go back in Settings > Design';
/**
 * The one-time notice after the update. 'show' for someone who used the app before it; 'skip' (never show it) for a
 * new person, who has no old look to go back to, and for someone already on the previous design by choice.
 */
export function newLookNotice(o: {
  seen: string | null;
  look: string | null;
  usedBefore: boolean;
}): 'show' | 'skip' | null {
  if (o.seen) return null;
  return o.usedBefore && lookOf(o.look) === 'worlds' ? 'show' : 'skip';
}

const WORLD_WORDS: Readonly<Record<string, WorldId>> = {
  forest: 'forest',
  foresttoshore: 'forest',
  shore: 'forest',
  volcano: 'volcano',
  volcanotofoundry: 'volcano',
  foundry: 'volcano',
  himalaya: 'himalaya',
  himalayas: 'himalaya',
  stars: 'himalaya',
  starstorooftop: 'himalaya',
  rooftop: 'himalaya',
  ocean: 'ocean',
  oceandepth: 'ocean',
  sea: 'ocean',
  monsoon: 'monsoon',
  monsoonghats: 'monsoon',
  ghats: 'monsoon',
};
const squash = (v: unknown) =>
  String(v == null ? '' : v)
    .toLowerCase()
    .replace(/[^a-z]+/g, '');
/** A world from its id, its name or a common word for it ("Ocean Depth", "himalayas"); null when it is none. */
export function worldFromWords(v: unknown): WorldId | null {
  const s = squash(v);
  return Object.prototype.hasOwnProperty.call(WORLD_WORDS, s) ? WORLD_WORDS[s] : null;
}

/** The design as the AI names it: 'new' or 'previous'. */
export type DesignName = 'new' | 'previous';
export function designFromWords(v: unknown): DesignName | null {
  const s = squash(v).replace(/(design|look|style)$/, '');
  if (['new', 'worlds', 'newworlds', 'living', 'livingworlds', 'thenew'].includes(s)) return 'new';
  if (['previous', 'old', 'classic', 'earlier', 'theold', 'theprevious', 'original'].includes(s)) return 'previous';
  return null;
}
