// Snippets: the Snippets sheet ('snippets', arg 'tray' | 'groups' | 'add'), the Updates panel (arg 'updates'),
// the viewer, and the Home bell count + strip state (homeBus). Ports the timers and listeners at the end of the
// old Snippets block (index.html ~8943-8997).
import { useEffect, useRef } from 'react';
import { cloud } from '../../app/cloud';
import { ui, useSheet } from '../../app/ui';
import {
  SN_BADGE_MS,
  SN_BOOT_EVERY_MS,
  SN_BOOT_TRIES,
  SN_FEED_RELOAD_MS,
  type SnView,
} from '../../lib/social/snippets';
import { KEYS } from '../../lib/storage/keys';
import { store } from '../../lib/storage/store';
import { jset, ready } from '../friends/lbStore';
import { SnippetsSheet, UpdatesSheet } from './SnippetsSheet';
import { badge, drawUp, isUpOpen, loadFeed, openModal, strip } from './snStore';
import { endView, V, Viewer } from './Viewer';

/** Old `openUp()`: the bell's Updates panel; opening it marks everything as seen. */
function openUp() {
  drawUp();
  ui.open('snippets-up');
  loadFeed();
  jset(KEYS.snSeen, Date.now());
  setTimeout(badge, 300);
}

const VIEWS: readonly string[] = ['tray', 'groups', 'add'];

/** Always mounted while the app is open. */
export function SnippetsLayer() {
  const { open, arg } = useSheet<string>('snippets');
  const last = useRef<string | null>(null);

  // Other features call ui.open('snippets', 'tray' | 'updates' | 'groups' | 'add').
  useEffect(() => {
    const now = open ? String(arg) : null;
    if (now === last.current) return;
    last.current = now;
    if (!open) return;
    if (arg === 'updates') {
      last.current = null;
      ui.close('snippets');
      openUp();
    } else if (typeof arg === 'string' && VIEWS.indexOf(arg) >= 0) openModal(arg as SnView);
    else if (arg !== 'mine') openModal('tray');
  }, [open, arg]);

  useEffect(() => {
    const paint = () => {
      strip();
      badge();
    };
    const offStore = store.subscribe(paint);
    const offCloud = cloud.subscribe(paint);
    const vis = () => {
      if (document.hidden) {
        if (V.on) endView('hidden');
      } else if (ready()) loadFeed();
    };
    const blur = () => {
      if (V.on) endView('hidden');
    };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('blur', blur);
    const feedT = setInterval(() => {
      if (!document.hidden && ready()) loadFeed();
    }, SN_FEED_RELOAD_MS);
    const badgeT = setInterval(() => {
      if (!document.hidden) {
        badge();
        if (isUpOpen()) drawUp();
      }
    }, SN_BADGE_MS);
    let tries = 0;
    let bootT: ReturnType<typeof setTimeout> | undefined;
    const boot = () => {
      if (ready()) loadFeed();
      else if (tries++ < SN_BOOT_TRIES) bootT = setTimeout(boot, SN_BOOT_EVERY_MS);
      paint();
    };
    boot();
    return () => {
      offStore();
      offCloud();
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('blur', blur);
      clearInterval(feedT);
      clearInterval(badgeT);
      clearTimeout(bootT);
    };
  }, []);

  return (
    <>
      <SnippetsSheet />
      <UpdatesSheet />
      <Viewer />
    </>
  );
}
