// The one-time "New look" notice after the update, in the app's own toast. It waits until the app is really in view
// (signed in, not locked, no sheet open), shows once and never again on this phone.
import { setNote } from '../../app/actions';
import { readLook } from '../../app/body';
import { cloud } from '../../app/cloud';
import { ui } from '../../app/ui';
import { showToast } from '../../components/kit';
import { NEW_LOOK_NOTICE, newLookNotice } from '../../lib/settings/look';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';

export const NOTICE_FIRST_MS = 2500;
export const NOTICE_EVERY_MS = 2000;
export const NOTICE_SHOWN_MS = 9000;

function inView(): boolean {
  const lock = document.getElementById('lock-screen');
  return (
    !document.hidden &&
    cloud.gate === 'open' &&
    !(lock && !lock.hidden) &&
    ui.openNames().length === 0 &&
    readLook() === 'worlds'
  );
}

/** Starts the wait; returns the stop function. */
export function startNewLookNotice(): () => void {
  const usedBefore = Object.keys(store.data).length > 0 || !!store.settings.onboarded;
  const what = newLookNotice({ seen: lsGet(KEYS.lookSeen), look: lsGet(KEYS.look), usedBefore });
  if (what === 'skip') setNote(KEYS.lookSeen, '1');
  if (what !== 'show') return () => {};
  let t: ReturnType<typeof setTimeout>;
  const tryShow = () => {
    if (lsGet(KEYS.lookSeen)) return;
    if (!inView()) {
      t = setTimeout(tryShow, NOTICE_EVERY_MS);
      return;
    }
    setNote(KEYS.lookSeen, '1');
    showToast(NEW_LOOK_NOTICE, {
      action: 'Settings',
      duration: NOTICE_SHOWN_MS,
      onAction: () => ui.pickTab('settings'),
    });
  };
  t = setTimeout(tryShow, NOTICE_FIRST_MS);
  return () => clearTimeout(t);
}
