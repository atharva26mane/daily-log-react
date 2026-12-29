// History tab (FEATURES section 25), calendar first (ask "Simpler screens and More tab", part 1): the month
// calendar with today picked, then the picked day's timeline in time order (swipe right to edit, left to delete
// with Undo) and "View all days". Search with its filters and Best and worst day open from the small header
// buttons as sheets. The weekly summary lives in Insights only. Built from the design kit (src/components/kit).
// Logic: src/lib/history. Same data, same behaviour.
import { useEffect, useState } from 'react';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { WorldBand } from '../worlds/band';
import { BottomSheet, Button, IconButton, PageHeader } from '../../components/kit';
import { toggleSelected } from '../../lib/history';
import { getTodayKey } from '../../lib/time/day';
import { AllDays } from './AllDays';
import { BestWorst } from './BestWorst';
import { useHistoryWorld } from './DayObject';
import { DayPanel } from './DayPanel';
import { keep } from './keep';
import { MonthGrid } from './MonthGrid';
import { SHOW_TODAY_EVENT } from './openDay';
import { SearchPanel } from './SearchPanel';
import './history.css';

export { openDay } from './openDay';
export { useHistoryBackground } from './background';

type HistSheet = 'search' | 'bw' | 'all' | null;

/** The History tab page (#history-screen). */
export function HistoryPage() {
  // The first time the tab opens, today is picked, so today's entries are right there (Home no longer lists them).
  const [picked, setSel] = useState<string | null>(() => {
    if (keep.sel === null) {
      keep.sel = getTodayKey();
      keep.selToday = true;
    }
    return keep.sel;
  });
  const [sheet, setSheet] = useState<HistSheet>(null);
  // the 4 AM day change redraws the page: a picked "today" moves on to the new day (docs/LIVE-UPDATES.md)
  useStore();
  const world = useHistoryWorld();
  const today = getTodayKey();
  const sel = picked !== null && keep.selToday ? today : picked;
  const pick = (k: string) => {
    const n = toggleSelected(sel, k);
    keep.sel = n;
    keep.selToday = n !== null && n === getTodayKey();
    setSel(n);
  };
  const close = () => {
    // a sheet's search box goes away while focused, which fires no blur: bring the tab bar back
    document.body.classList.remove('kb-open');
    setSheet(null);
  };
  // The page colours follow the theme tokens (same as Home); the tab bar hides while the keyboard is up.
  useEffect(() => {
    document.body.classList.add('hx-hist');
    return () => document.body.classList.remove('hx-hist', 'kb-open');
  }, []);
  useEffect(() => {
    const show = () => {
      document.body.classList.remove('kb-open');
      setSheet(null);
      keep.cal = null;
      keep.sel = getTodayKey();
      keep.selToday = true;
      setSel(keep.sel);
    };
    window.addEventListener(SHOW_TODAY_EVENT, show);
    return () => window.removeEventListener(SHOW_TODAY_EVENT, show);
  }, []);
  const head = (
    <PageHeader
      title="History"
      actions={
        <>
          <IconButton id="hist-open-search" icon="search" label="Search entries" onClick={() => setSheet('search')} />
          <IconButton id="hist-open-bw" icon="star" label="Best and worst day" onClick={() => setSheet('bw')} />
          <Button
            variant="ghost"
            id="close-history-btn"
            onClick={() => {
              ui.setDay(null);
              ui.setTab('home');
              window.scrollTo(0, 0);
            }}
          >
            Today
          </Button>
        </>
      }
    />
  );
  return (
    <div
      id="history-screen"
      className="screen active ds-body hist"
      data-testid="screen-history"
      onFocus={(e) => {
        if ((e.target as Element).matches?.('input')) document.body.classList.add('kb-open');
      }}
      onBlur={() => document.body.classList.remove('kb-open')}
    >
      <div className="hist-in">
        <WorldBand screen="history" title={head} />
        <MonthGrid sel={sel} onSel={pick} />
        <DayPanel sel={sel} />
        {world && !sel && <p className="hist-note hist-pick">Tap a day to see what you logged.</p>}
        <Button variant="secondary" block id="hist-all-btn" icon="list" onClick={() => setSheet('all')}>
          View all days
        </Button>
      </div>
      <BottomSheet id="hist-search-sheet" open={sheet === 'search'} onClose={close} title="Search">
        {sheet === 'search' && <SearchPanel />}
      </BottomSheet>
      <BottomSheet id="hist-bw-sheet" open={sheet === 'bw'} onClose={close} title="Best and worst day">
        {sheet === 'bw' && <BestWorst />}
      </BottomSheet>
      <BottomSheet id="hist-all-sheet" open={sheet === 'all'} onClose={close} title="All days">
        {sheet === 'all' && <AllDays />}
      </BottomSheet>
    </div>
  );
}
