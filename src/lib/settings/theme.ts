// Themes. Ports the theme block (old index.html ~5844-5866) and the theme part of `UI_SET` (~3838).
// Stored in localStorage `daily_log_theme_v1` (KEYS.theme) as 'forest' | 'volcano' | 'himalaya'.

export const THEMES = ['forest', 'volcano', 'himalaya'] as const;
export type ThemeName = (typeof THEMES)[number];

export const THEME_OPTIONS: ReadonlyArray<{ id: ThemeName; name: string; sub: string }> = [
  { id: 'forest', name: 'Forest', sub: 'Trees, hills and the sea' },
  { id: 'volcano', name: 'Volcano', sub: 'Down into the earth to a foundry' },
  { id: 'himalaya', name: 'Himalaya', sub: 'From the stars to a rooftop kite' },
];

export const SHORE_TITLE_FOREST = 'Your week on the shore';
export const SHORE_SUB_FOREST =
  'A filled shell means you reached your water target that day. Tap a shell to open the day.';

/** The stored value, 'forest' when nothing is saved (old: `localStorage.getItem(KEY) || 'forest'`). */
export function storedTheme(raw: string | null): string {
  return raw || 'forest';
}

/** Which body classes are on: theme-volcano / theme-himalaya. Any other value looks like forest. */
export function themeClasses(n: string): { volcano: boolean; himalaya: boolean } {
  return { volcano: n === 'volcano', himalaya: n === 'himalaya' };
}

/** What the page reads back from the body classes (old `theme()` / `UI_SET.theme.get`). */
export function effectiveTheme(n: string): ThemeName {
  return n === 'volcano' ? 'volcano' : n === 'himalaya' ? 'himalaya' : 'forest';
}

/** Settings row value. */
export function themeLabel(n: string): string {
  const t = effectiveTheme(n);
  return t === 'volcano' ? 'Volcano' : t === 'himalaya' ? 'Himalaya' : 'Forest';
}

/** Shore title and sub text for the theme (old `apply`). */
export function shoreTexts(n: string): { title: string; sub: string } {
  // OLD-BUG-ish: an unknown stored name gets the 'Your week' title but the forest sub text. Kept as-is.
  return {
    title: n === 'forest' ? SHORE_TITLE_FOREST : 'Your week',
    sub:
      n === 'volcano'
        ? 'A glowing shell means you reached your water target that day. Tap one to open that day.'
        : n === 'himalaya'
          ? 'A filled shell means you reached your water target that day. Tap one to open that day.'
          : SHORE_SUB_FOREST,
  };
}
