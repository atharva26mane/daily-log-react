// The chosen world for the screens behind More, live. null = the previous design is on show.
import { useSyncExternalStore } from 'react';
import { cloud } from '../../app/cloud';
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

/** An approved account on this phone, also before the server answered or with no internet. */
export const useApproved = () =>
  useSyncExternalStore(cloud.subscribe, () => !!(cloud.me && cloud.me.status === 'approved'));
