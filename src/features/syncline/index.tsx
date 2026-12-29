// One quiet line on Home, only while offline or while the last cloud save failed.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { cloud } from '../../app/cloud';
import './syncline.css';

/** A drop shorter than this shows nothing. */
export const SHOW_AFTER_MS = 4000;
/** It must stay fixed this long before the line goes. */
export const HIDE_AFTER_MS = 1500;

type Trouble = 'offline' | 'unsaved' | null;

function onNet(fn: () => void) {
  window.addEventListener('online', fn);
  window.addEventListener('offline', fn);
  return () => {
    window.removeEventListener('online', fn);
    window.removeEventListener('offline', fn);
  };
}

export function SyncLine() {
  const online = useSyncExternalStore(onNet, () => navigator.onLine !== false);
  const sync = useSyncExternalStore(cloud.subscribe, () => cloud.syncText);
  // A failed save stays failed through the next "Saving", until a save works ("Synced") or sign out ("").
  const [failed, setFailed] = useState(sync === 'Waiting for internet');
  if (sync === 'Waiting for internet' && !failed) setFailed(true);
  else if (sync !== 'Waiting for internet' && sync !== 'Saving' && failed) setFailed(false);

  const now: Trouble = !online ? 'offline' : failed ? 'unsaved' : null;
  const [shown, setShown] = useState<Trouble>(null);
  const appears = shown === null;
  const goes = now === null;
  // Changing between the two kinds of trouble keeps the line up and only swaps the words.
  if (!appears && !goes && shown !== now) setShown(now);
  useEffect(() => {
    if (appears === goes) return;
    const t = setTimeout(() => setShown(now), appears ? SHOW_AFTER_MS : HIDE_AFTER_MS);
    return () => clearTimeout(t);
  }, [appears, goes, now]);

  if (!shown) return null;
  return (
    <div className="syncline" role="status">
      <span>{shown === 'offline' ? 'Offline. Saved on this phone.' : 'Not in cloud yet.'}</span>
      {shown === 'unsaved' && (
        // the same call the app makes when the internet comes back: sends only if something is unsent
        <button type="button" onClick={() => cloud.onOnline()}>
          Retry
        </button>
      )}
    </div>
  );
}
