// Which living world is on show for the + sheet, the entry sheet, Talk to AI and the to-do list
// (null = the previous design, which these screens must leave exactly as it was).
import { readLook } from '../../../app/body';
import { useStore } from '../../../app/useStore';
import { worldOf, type WorldId } from '../../../lib/settings/look';
import { KEYS } from '../../../lib/storage/keys';
import { lsGet } from '../../../lib/storage/local';

export function readWorld(): WorldId | null {
  return readLook() === 'worlds' ? worldOf(lsGet(KEYS.theme)) : null;
}
/** Redraws when the look or the world changes (both go through the store). */
export function useWorldLook(): WorldId | null {
  useStore();
  return readWorld();
}
