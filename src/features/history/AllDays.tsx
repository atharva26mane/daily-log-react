// "All days": every day with entries, newest first (old renderHistory).
import { useStore } from '../../app/useStore';
import { Card, EmptyState } from '../../components/kit';
import { getWaterTotal } from '../../lib/history';
import { getTodayKey, shortDate, weekdayLong } from '../../lib/time/day';
import { openDay } from './openDay';

export function AllDays() {
  const s = useStore();
  const todayKey = getTodayKey();
  const keys = Object.keys(s.data)
    .filter((k) => Array.isArray(s.data[k]) && s.data[k].length > 0)
    .sort((a, b) => b.localeCompare(a));
  if (!keys.length)
    return (
      <Card id="p5-all" title="All days">
        <div id="history-list">
          <EmptyState title="No saved days yet" text="Log something on the main page and it will show up here." />
        </div>
      </Card>
    );
  return (
    <Card id="p5-all" title="All days">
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
              <span className="hist-day-main">
                <b className="h-day">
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
    </Card>
  );
}
