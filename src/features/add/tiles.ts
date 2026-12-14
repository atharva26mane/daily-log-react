// The Quick tiles of the + sheet: [action, label, kit icon, tile icon colour (a token)].
import type { IconName } from '../../components/kit';

export const TILES: readonly (readonly [string, string, IconName, string])[] = [
  ['water', 'Water', 'drop', 'var(--cat-water)'],
  ['entry', 'Entry', 'edit', 'var(--accent)'],
  ['todo', 'To-do', 'list', 'var(--cat-move)'],
  ['reminder', 'Reminder', 'bell', 'var(--cat-food)'],
  ['checkin', 'Check-in', 'check', 'var(--cat-mood)'],
  ['plans', 'Plans', 'calendar', 'var(--accent)'],
  ['snippets', 'Snippets', 'note', 'var(--cat-meds)'],
  ['forest', 'Forest', 'tree', 'var(--cat-move)'],
  ['weight', 'Weight', 'scale', 'var(--cat-body)'],
  ['meds', 'Medicines', 'pill', 'var(--cat-meds)'],
  ['habits', 'Habits', 'star', 'var(--accent)'],
];
