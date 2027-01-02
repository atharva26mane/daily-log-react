// What the app is busy with in the background (an update download, a backup), above the tab bar: what it is, how far it
// is and a way to put it away. The person keeps using the app meanwhile. Nothing is drawn while nothing runs.
import { useEffect, useState } from 'react';
import { hideActivity, useActivities } from '../lib/activity';
import { Icon, haptic } from './kit';
import './activity.css';

/** Work shorter than this never shows, so quick jobs do not flash. */
export const SHOW_AFTER_MS = 500;

function Pill({ id, label, percent }: { id: string; label: string; percent: number | null }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), SHOW_AFTER_MS);
    return () => clearTimeout(t);
  }, []);
  if (!late) return null;
  return (
    <div className="act-pill ds-body" id="activity-pill" data-activity={id}>
      <div className="act-row">
        <Icon name="download" size="sm" />
        <span className="act-label">{label}</span>
        {percent !== null && <span className="act-pct">{percent}%</span>}
        <button
          type="button"
          className="act-hide"
          aria-label={'Hide. ' + label + ' goes on in the background'}
          onClick={() => {
            haptic('tap');
            hideActivity(id);
          }}
        >
          Hide
        </button>
      </div>
      <div
        className={'act-track' + (percent === null ? ' is-unknown' : '')}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
      >
        <i style={percent === null ? undefined : { transform: `scaleX(${percent / 100})` }} />
      </div>
    </div>
  );
}

export function ActivityPill() {
  const a = useActivities().filter((x) => !x.hidden);
  const last = a[a.length - 1];
  return last ? <Pill key={last.run} id={last.id} label={last.label} percent={last.percent} /> : null;
}
