// Pictures of Forest to Shore, and where the day's root runs through the soil.
const files = import.meta.glob<string>(
  ['../../../assets/worlds/forest/*.webp', '!../../../assets/worlds/forest/w1_soil.webp'],
  { eager: true, query: '?url', import: 'default' },
);
/** art('w1_far') = the picture's address. */
export const art = (name: string): string => files['../../../assets/worlds/forest/' + name + '.webp'] || '';

/** Soil picture's own root ends here (design px below the grass); from here the repeating root goes on. */
export const ROOT_FROM = 388;
/** The repeating root's height (root.webp). */
const ROOT_TILE = 550;

/** x of the root's middle, y design px below the top of the soil: the same curve the pictures were drawn with. */
export function rootX(y: number): number {
  if (y < ROOT_FROM) {
    const p = Math.max(0, y) * 2;
    return (78 + 13 * Math.sin(p / 118) + 8 * Math.sin(p / 47 + 1)) / 2;
  }
  const u = ((y - ROOT_FROM) / ROOT_TILE) * Math.PI * 2;
  return (73.97 + 13 * Math.sin(u) + 6 * Math.sin(u * 2)) / 2;
}
