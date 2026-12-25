// Changing the world or the design, from Settings, the picker or the AI. Both are this phone's own choices: nothing in
// the diary, the reminders or the sync is touched. The page (<html>, <body>) is set first, then one redraw everywhere,
// so no reload is needed in either direction.
import { redraw, setNote } from '../../../app/actions';
import { setLookCrashed } from '../../../app/body';
import type { Look, WorldId } from '../../../lib/settings/look';
import { KEYS } from '../../../lib/storage/keys';
import { reapplyBody } from '../../settings/effects';

export function switchWorld(id: WorldId): void {
  setNote(KEYS.theme, id);
  reapplyBody();
  redraw(KEYS.theme);
}

/** New worlds also ends the "a world crashed" fallback, so the worlds are tried again now. */
export function switchLook(look: Look): void {
  setNote(KEYS.look, look);
  if (look === 'worlds') setLookCrashed(false);
  reapplyBody();
  redraw(KEYS.look);
}
