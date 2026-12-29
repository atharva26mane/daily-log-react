// header.top of the today page (old index.html ~1834-1859): date, "Past day, ..." label, greeting clock (tickClock
// ~5335), the top icon buttons (~5686-5965), the Home bell (settings-tab ~2632-2652), the tray (~10935-10941) and the
// past-day History / Today buttons (~5696-5706). renderMain's header part: ~4934-4946.
import { useEffect, useRef } from 'react';
import { ui } from '../../app/ui';
import { greetingWithName } from '../../lib/home/greeting';
import { bellBadge, bellRings } from '../../lib/home/tabs';
import { TRAY_AFTER_ACTION_MS, TRAY_AUTO_CLOSE_MS } from '../../lib/forest/tree';
import { store } from '../../lib/storage/store';
import { shortDate, weekdayLong } from '../../lib/time/day';
import { SyncLine } from '../syncline';
import { useHomeBus, useNow } from './homeBus';

/** The tray (hidden by CSS under has-tabs, kept like the old page). */
function useTray(btn: React.RefObject<HTMLButtonElement | null>) {
  useEffect(() => {
    const b = document.body;
    let t: ReturnType<typeof setTimeout> | undefined;
    const set = (on: boolean) => {
      b.classList.toggle('tray-open', on);
      if (btn.current) btn.current.setAttribute('aria-expanded', on ? 'true' : 'false');
      clearTimeout(t);
      if (on) t = setTimeout(() => set(false), TRAY_AUTO_CLOSE_MS);
    };
    const onBtn = (e: MouseEvent) => {
      e.stopPropagation();
      set(!b.classList.contains('tray-open'));
    };
    const onDoc = (e: MouseEvent) => {
      const el = e.target as Element;
      if (b.classList.contains('tray-open') && !(el.closest && el.closest('#today-actions, #tray-btn'))) set(false);
      else if (el.closest && el.closest('#today-actions .icon-btn')) setTimeout(() => set(false), TRAY_AFTER_ACTION_MS);
    };
    const el = btn.current;
    if (el) el.addEventListener('click', onBtn);
    document.addEventListener('click', onDoc);
    return () => {
      clearTimeout(t);
      if (el) el.removeEventListener('click', onBtn);
      document.removeEventListener('click', onDoc);
      b.classList.remove('tray-open');
    };
  }, [btn]);
}

/** The bell count, "9+", and a ring when it goes up. */
function useBellRing(count: number, bell: React.RefObject<HTMLButtonElement | null>) {
  const last = useRef(-1);
  useEffect(() => {
    const b = bell.current;
    if (count === last.current) return;
    if (b && bellRings(last.current, count)) {
      b.classList.remove('ring');
      void b.offsetWidth;
      b.classList.add('ring');
    }
    last.current = count;
  }, [count, bell]);
}

export function Header({ dayKey, past }: { dayKey: string; past: boolean }) {
  const now = useNow(1000);
  const bus = useHomeBus();
  const trayBtn = useRef<HTMLButtonElement>(null);
  const bellBtn = useRef<HTMLButtonElement>(null);
  useTray(trayBtn);
  useBellRing(bus.bell, bellBtn);
  useEffect(() => {
    if (past) document.body.classList.remove('tray-open');
  }, [past]);
  const badge = bellBadge(bus.bell);
  const greet = greetingWithName(now, store.settings.name);
  return (
    <header className="top">
      <div>
        <h1 id="header-date">{weekdayLong(dayKey)}</h1>
        <div id="header-label" className={'top-sub' + (past ? '' : ' hide-date')}>
          {past ? 'Past day, ' + shortDate(dayKey) : shortDate(dayKey)}
        </div>
        <div id="clock" className="clock" aria-label="Greeting" style={past ? { display: 'none' } : undefined}>
          {greet}
        </div>
        <SyncLine />
      </div>
      <div className="top-actions" id="today-actions" style={{ display: past ? 'none' : 'flex' }}>
        <button className="icon-btn" id="open-history-btn" aria-label="History" onClick={() => ui.setTab('history')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M12 7v5l4 2" />
          </svg>
        </button>
        <button className="icon-btn" id="open-insights-btn" aria-label="Insights" onClick={() => ui.open('insights')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 3v16a2 2 0 0 0 2 2h16" />
            <path d="M18 17V9" />
            <path d="M13 17V5" />
            <path d="M8 17v-3" />
          </svg>
        </button>
        <button className="icon-btn" id="open-lb-btn" aria-label="Leaderboard" onClick={() => ui.open('friends')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2" />
            <path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2" />
            <path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3" />
            <path d="M4 22h16" />
            <path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z" />
            <path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3" />
          </svg>
        </button>
        <button
          className="icon-btn"
          id="open-bell-btn"
          aria-label="Updates"
          onClick={() => ui.open('snippets', 'updates')}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          </svg>
          <span className="bell-n" id="bell-n" hidden={!bus.bell}>
            {bus.bell}
          </span>
        </button>
        <button className="icon-btn" id="open-settings-btn" aria-label="Settings" onClick={() => ui.setTab('settings')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
        <button
          className="icon-btn"
          hidden
          id="open-backup-btn"
          aria-label="Backup and restore"
          onClick={() => ui.open('backup')}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 15V3" />
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <path d="m7 10 5 5 5-5" />
          </svg>
        </button>
        <button
          className="icon-btn"
          hidden
          id="open-theme-btn"
          aria-label="Choose theme"
          onClick={() => ui.open('theme')}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" />
            <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
            <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
            <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
            <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
          </svg>
        </button>
        <button
          className="icon-btn"
          hidden
          id="open-ai-btn"
          aria-label="AI settings"
          onClick={() => ui.open('ai-settings')}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z" />
            <path d="M20 2v4" />
            <path d="M22 4h-4" />
            <circle cx="4" cy="20" r="2" />
          </svg>
        </button>
      </div>
      <button
        className="hx-bell"
        id="hx-bell"
        type="button"
        aria-label={badge.aria}
        ref={bellBtn}
        onClick={() => ui.open('snippets', 'updates')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        </svg>
        <span className="hx-bell-n" id="hx-bell-n" hidden={badge.hidden}>
          {badge.text}
        </span>
      </button>
      <button
        className="tray-btn"
        id="tray-btn"
        type="button"
        aria-label="Menu"
        aria-expanded="false"
        ref={trayBtn}
        style={{ display: past ? 'none' : 'flex' }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="6" cy="12" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="18" cy="12" r="1.6" />
        </svg>
        <span className="tray-dot" id="tray-dot" hidden={!bus.bell}></span>
      </button>
      <div className="top-actions" id="past-actions" style={{ display: past ? 'flex' : 'none' }}>
        <button className="pill-btn" id="back-to-history-btn" onClick={() => ui.setTab('history')}>
          History
        </button>
        <button className="pill-btn" id="back-to-today-btn" onClick={() => ui.setDay(null)}>
          Today
        </button>
      </div>
    </header>
  );
}
