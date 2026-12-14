// Bottom tab bar and Updates bell rules. Ports the home-tabs block (old index.html ~2332-2403: tab click
// handler, `sync`, `mark`) and the settings-tab bell block (~2632-2660: `copy`). DOM wiring stays in Phase 4.

/** The tab bar, left to right. Settings is no longer a tab: it opens from More (ask "Simpler screens", part 4). */
export const TABS = ['home', 'water', 'add', 'history', 'more'] as const;
/** A page the app can show: a tab, or the Settings page (opened from More, which stays lit). */
export type TabName = (typeof TABS)[number] | 'settings';

export const TAB_LABELS: Record<TabName, string> = {
  home: 'Home',
  water: 'Water',
  add: 'Add',
  history: 'History',
  more: 'More',
  settings: 'Settings',
};

export interface ScreenState {
  settingsOpen: boolean;
  /** The More page shows. */
  onMore?: boolean;
  onHistory: boolean;
  onMain: boolean;
  pastDay: boolean;
  /** Home/Water view of today (`__hx.mode()`). */
  mode: 'home' | 'water';
}

/** Which tab is lit (old `sync`). null = leave as it is (not on the main screen). */
export function litTab(s: ScreenState): TabName | null {
  if (s.settingsOpen || s.onMore) return 'more';
  if (s.onHistory) return 'history';
  if (!s.onMain) return null;
  return s.pastDay ? 'home' : s.mode;
}

export type TabAction =
  | { do: 'mode'; mode: 'home' | 'water' }
  | { do: 'quickSheet' }
  | { do: 'addEntry' }
  | { do: 'history' }
  | { do: 'openSettings' }
  | { do: 'closeSettings' };

/**
 * What a tab tap does (old click handler). Any tab but Settings first closes the Settings page.
 * + opens the quick sheet when it exists, else goes to today and opens Add entry.
 */
export function tabAction(
  name: TabName,
  o: { settingsOpen: boolean; hasQuickSheet: boolean },
): {
  closeSettingsFirst: boolean;
  action: TabAction;
} {
  const closeSettingsFirst = name !== 'settings';
  let action: TabAction;
  if (name === 'home' || name === 'water') action = { do: 'mode', mode: name };
  else if (name === 'add') action = o.hasQuickSheet ? { do: 'quickSheet' } : { do: 'addEntry' };
  else if (name === 'history') action = { do: 'history' };
  else action = o.settingsOpen ? { do: 'closeSettings' } : { do: 'openSettings' };
  return { closeSettingsFirst, action };
}

/** Settings quick tiles, in order (old `#set-quick`). `go` is the old opener id. */
export const SETTINGS_QUICK: ReadonlyArray<{ go: string; label: string }> = [
  { go: 'open-insights-btn', label: 'Insights' },
  { go: 'open-lb-btn', label: 'Friends' },
  { go: 'open-bell-btn', label: 'Updates' },
  { go: 'open-theme-btn', label: 'Theme' },
  { go: 'open-ai-btn', label: 'AI' },
  { go: 'open-backup-btn', label: 'Backup' },
];

/** Bell badge text ("9+" above 9) and aria-label. */
export function bellBadge(n: number): { hidden: boolean; text: string; aria: string } {
  return { hidden: !n, text: n > 9 ? '9+' : String(n), aria: n ? 'Updates, ' + n + ' new' : 'Updates' };
}

/** The bell rings when the count went up (not on the first read, when last is -1). */
export function bellRings(last: number, now: number): boolean {
  return now > last && last >= 0;
}

export const BELL_POLL_MS = 2000;
export const HOME_REDRAW_MS = 30000;
export const HOME_ENTER_ANIM_MS = 800;

/**
 * Body view class while the Settings page shows. Old Settings was a page over #main-screen / #history-screen,
 * which stayed open under it, so body.hx-home / body.hx-water stayed on (home-next `apply` ~2873-2879): the tab bar,
 * the page colour behind it and the quick tiles keep the Home look. Over History or a past day there is none.
 */
export function viewUnderSettings(under: TabName, pastDay: boolean): 'home' | 'water' | null {
  if (pastDay) return null;
  return under === 'home' || under === 'water' ? under : null;
}

/**
 * Settings rows whose old handler first closed the Settings page, so the sheet opens over Home / Water / History,
 * then opened the sheet after `wait` ms. Old index.html: set-wsz-row ~3609 (140), set-cats-row ~6031 (120),
 * set-admin-row ~6507, set-rem-row ~6776, set-fb-row ~6840, set-plan-row ~7010 (150), set-lb-row ~7945 (140),
 * set-bottle-row ~8220 (140), set-mem-row ~8390 (140), set-lock-row ~10837. Every other row and the quick tiles
 * keep the page under the sheet.
 */
export const SETTINGS_ROWS_CLOSE_FIRST: Readonly<Record<string, number>> = {
  'set-wsz-row': 140,
  'set-cats-row': 120,
  'set-admin-row': 0,
  'set-rem-row': 0,
  'set-fb-row': 0,
  'set-plan-row': 150,
  'set-lb-row': 140,
  'set-bottle-row': 140,
  'set-mem-row': 140,
  'set-lock-row': 0,
};
