// History tab (FEATURES section 25): calendar, the picked day (today's entries too), search, best and worst day,
// weekly summary and the "All days" list. Built from the design kit (src/components/kit) like Home: the kit page
// header replaces the old scene (the scene stays on Home only). Logic: src/lib/history. Same data, same behaviour.
import { useEffect, useState } from 'react';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Button, Card, PageHeader } from '../../components/kit';
import { toggleSelected } from '../../lib/history';
import { getTodayKey } from '../../lib/time/day';
import { openWeekly } from '../insights/weekly';
import { AllDays } from './AllDays';
import { BestWorst } from './BestWorst';
import { DayPanel } from './DayPanel';
import { keep } from './keep';
import { MonthGrid } from './MonthGrid';
import { SearchPanel } from './SearchPanel';
import './history.css';

export { openDay } from './openDay';
export { useHistoryBackground } from './background';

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
  // the 4 AM day change redraws the page: a picked "today" moves on to the new day (docs/LIVE-UPDATES.md)
  useStore();
  const today = getTodayKey();
  const sel = picked !== null && keep.selToday ? today : picked;
  const pick = (k: string) => {
    const n = toggleSelected(sel, k);
    keep.sel = n;
    keep.selToday = n !== null && n === getTodayKey();
    setSel(n);
  };
  // The page colours follow the theme tokens (same as Home); the tab bar hides while the keyboard is up.
  useEffect(() => {
    document.body.classList.add('hx-hist');
    return () => document.body.classList.remove('hx-hist', 'kb-open');
  }, []);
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
        <PageHeader
          title="History"
          sub="Tap a day to open it"
          actions={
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
          }
        />
        <MonthGrid sel={sel} onSel={pick} />
        <DayPanel sel={sel} />
        <SearchPanel />
        <BestWorst />
        <Card id="wk-hist" aria-label="Weekly summary" title="Weekly summary">
          <p className="hist-note" style={{ marginTop: 0 }}>
            Water, days logged, your best day and badges for the week.
          </p>
          <Button variant="secondary" block className="hist-card-act" data-wk="open" onClick={() => openWeekly()}>
            See my week
          </Button>
        </Card>
        <AllDays />
      </div>
    </div>
  );
}
