// Boot-time storage care, like the end of the old main script (old index.html ~3395-3425, called at ~5841-5842):
// bring the data back from the IndexedDB safety copy when the browser wiped localStorage (with a toast), and ask
// the browser not to delete this site's data.

/** Old restoreFromMirror toast. */
export const RESTORED_MSG = 'Your saved data was restored';

/** Ask the browser not to delete this site's data (old `protectStorage`). True when the data is kept. */
export async function protectStorage(): Promise<boolean> {
  try {
    const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (s && s.persist) {
      if (await s.persisted()) return true;
      return await s.persist();
    }
  } catch {
    /* ignore */
  }
  return false;
}

/**
 * Old boot: `restoreFromMirror(); protectStorage();` (both started, neither awaited by the page).
 * `tell` gets "Your saved data was restored" when the safety copy was used.
 */
export function bootStorage(
  store: { restoreFromMirror(): Promise<boolean> },
  tell: (msg: string) => void,
): Promise<void> {
  const done = store.restoreFromMirror().then(
    (r) => {
      if (r) tell(RESTORED_MSG);
    },
    () => {},
  );
  void protectStorage();
  return done;
}
