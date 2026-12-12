import { useSyncExternalStore } from 'react';
import { store } from '../lib/storage/store';

/** Re-render when data or settings change. Returns the store. */
export function useStore() {
  useSyncExternalStore(store.subscribe, store.getVersion);
  return store;
}
