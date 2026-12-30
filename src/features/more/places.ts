// The More tab (ask "Simpler screens and More tab", part 4): the places that used to be spread over Settings tiles,
// the + sheet and the Home header, each opened by the sheet name it already had.
import type { IconName } from '../../components/kit';

/** [id, label, kit icon, icon colour (a token), sheet to open, sheet argument]. */
export const MORE_PLACES: readonly (readonly [string, string, IconName, string, string, unknown])[] = [
  ['insights', 'Insights', 'chart', 'var(--cat-mood)', 'insights', true],
  ['plans', 'Plans', 'calendar', 'var(--accent)', 'plans', true],
  ['snippets', 'Snippets', 'note', 'var(--cat-meds)', 'snippets', true],
  ['forest', 'Your forest', 'tree', 'var(--cat-move)', 'forest', true],
  ['friends', 'Friends', 'user', 'var(--cat-move)', 'friends', true],
  ['reminders', 'Reminders', 'bell', 'var(--cat-food)', 'reminders', true],
  ['meds', 'Medicines', 'pill', 'var(--cat-meds)', 'meds', true],
  ['habits', 'Habits', 'star', 'var(--accent)', 'habits', true],
  ['weight', 'Weight', 'scale', 'var(--cat-body)', 'weight', true],
  ['counts', 'Counters', 'target', 'var(--cat-mood)', 'counts', true],
];
