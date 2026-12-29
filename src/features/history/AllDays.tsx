// History's "All days" sheet: days with entries, newest first (old renderHistory). Shows the last 30 days; "Show more" adds 30
// more days each tap, and goes away when nothing older is left.
import { useState } from 'react';
import { useStore } from '../../app/useStore';
import { Button, enter } from '../../components/kit';
import { dayState, getWaterTotal } from '../../lib/history';
import { getTodayKey, shiftDateKey, shortDate, weekdayLong } from '../../lib/time/day';
import { StateView } from '../states/StateView';
import { DayObject, useHistoryWorld } from './DayObject';
import { openDay } from './openDay';

/** Days shown first, and added by each "Show more". */
export const ALL_DAYS_STEP = 30;

export function AllDays() {
  const s = useStore();
  const [days, setWindow] = useState(ALL_DAYS_STEP);
  const world = useHistoryWorld();
  const todayKey = getTodayKey();
  const all = Object.keys(s.data)
    .filter((k) => Array.isArray(s.data[k]) && s.data[k].length > 0)
    .sort((a, b) => b.localeCompare(a));
  // the last `window` days, today included
  const from = shiftDateKey(todayKey, -(days - 1));
  const keys = all.filter((k) => k >= from);
  const older = all.length - keys.length;
  if (!all.length)
    return (
      <div id="p5-all" className="hist-sheet-body">
        <div id="history-list">
          <StateView kind="empty" title="No saved days yet" text="Log something on the main page." />
        </div>
      </div>
    );
  return (
    <div id="p5-all" className="hist-sheet-body">
      {!keys.length && <p className="hist-note">{'Nothing logged in the last ' + days + ' days.'}</p>}
      <div id="history-list" className="hist-all">
        {keys.map((key) => {
          const entries = s.data[key];
          const water = getWaterTotal(entries);
          const pct = Math.min(100, Math.round((water / s.waterTarget) * 100));
          const n = entries.length;
          return (
            <button
              type="button"
              className="hist-row hist-day-row"
              data-date={key}
              key={key}
              onClick={() => openDay(key)}
            >
              {world && <DayObject world={world} state={dayState(key, todayKey, key, true, water >= s.waterTarget)} />}
              <span className="hist-day-main">
                <b>
                  {weekdayLong(key)}
                  {key === todayKey ? ' (today)' : ''}
                </b>
                <small>{shortDate(key)}</small>
              </span>
              <span className="hist-day-side">
                <b>{water + ' ml'}</b>
                <span className="hist-bar">
                  <i style={{ width: pct + '%' }} />
                </span>
                <span>{n + (n === 1 ? ' entry' : ' entries')}</span>
              </span>
            </button>
          );
        })}
      </div>
      {older > 0 && (
        <Button
          variant="secondary"
          block
          id="p5-more"
          className="hist-card-act"
          onClick={() => {
            const before = keys.length;
            setWindow(days + ALL_DAYS_STEP);
            // the new rows rise in
            requestAnimationFrame(() => {
              const rows = document.querySelectorAll('#history-list .hist-day-row');
              enter(Array.from(rows).slice(before), { stagger: 20 });
            });
          }}
        >
          Show more
        </Button>
      )}
    </div>
  );
}
