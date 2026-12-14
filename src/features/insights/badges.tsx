// Badges (FEATURES 26): the background `reconcile` (on every redraw, every 60 s, when the app comes back) and the
// badge row that the Forest sheet shows. Ports `reconcile`, `celebrate`, `readShadow`, `writeShadow`, `html` and
// `tick` of the p5-rewards block (index.html ~10565-10593, 10667-10672). Logic: src/lib/rewards/badges.ts.
import { useEffect, type ReactNode } from 'react';
import { useStore } from '../../app/useStore';
import { toast } from '../../components/toast';
import { getWaterTotal } from '../../lib/history/water';
import { badgeList, readShadow, reconcileBadges, type BadgeId } from '../../lib/rewards';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { Settings } from '../../lib/storage/types';
import { afterWelcome } from '../../lib/welcome/gate';
import { setPref, patchSettings } from '../../app/actions';

/** Fired on window when a badge is earned today (old `window.__forest.celebrate()`: the crab is happy for 5 s). */
export const BADGE_EVENT = 'dl:badge-earned';

/** Writes only when something really changed, so a plain redraw never saves (no sync loop). */
export function runBadges() {
  const r = reconcileBadges(
    store.settings.badges,
    readShadow(lsGet(KEYS.badges)),
    store.data,
    new Date(),
    store.waterTarget,
    getWaterTotal,
  );
  if (r.save) {
    patchSettings({ badges: r.merged as Settings['badges'] });
  }
  if (r.celebrate.length) {
    try {
      window.dispatchEvent(new CustomEvent(BADGE_EVENT, { detail: { ids: r.celebrate } }));
    } catch {
      /* ignore */
    }
    // the toast waits while the morning welcome is open
    const t = r.toast;
    if (t) afterWelcome(() => toast(t));
  }
  if (r.writeShadow) setPref(KEYS.badges, JSON.stringify(r.merged));
}

export function useBadgeTick() {
  const v = useStore().getVersion();
  useEffect(() => {
    try {
      runBadges();
    } catch {
      /* ignore */
    }
  }, [v]);
  useEffect(() => {
    const safe = () => {
      try {
        runBadges();
      } catch {
        /* ignore */
      }
    };
    const t = setInterval(safe, 60000);
    const vis = () => {
      if (!document.hidden) safe();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
    };
  }, []);
}

const ICON: Record<BadgeId, ReactNode> = {
  first: (
    <>
      <path d="M5 19l1-4L17 4l3 3L9 18z" />
      <path d="M14 7l3 3" />
    </>
  ),
  streak7: <path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z" />,
  comeback: (
    <>
      <path d="M4 12a8 8 0 1 0 3-6.2" />
      <path d="M4 4v4h4" />
    </>
  ),
};

/** Old `__rewards.html()`: the badge row for the Forest sheet. */
export function BadgeRow() {
  const s = useStore();
  return (
    <div className="bd-row">
      <h3 className="bd-h ds-group-title">Badges</h3>
      <ul className="bd-list">
        {badgeList(s.settings.badges).map((b) => (
          <li key={b.id} className={'bd' + (b.earned ? ' on' : '')} aria-label={b.label}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {ICON[b.id]}
            </svg>
            <b>{b.name}</b>
            <small>{b.sub}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
