// The chosen world for the screens behind More, live. null = the previous design is on show.
import { readLook } from '../../app/body';
import { useStore } from '../../app/useStore';
import { worldOf, type WorldId } from '../../lib/settings/look';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';

export const worldNow = (): WorldId | null => (readLook() === 'worlds' ? worldOf(lsGet(KEYS.theme)) : null);
export function useWorldId(): WorldId | null {
  useStore();
  return worldNow();
}
