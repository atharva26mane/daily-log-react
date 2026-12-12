// The water nudge banner (used when no water plan v1 is on). Port of old index.html ~6868-6898;
// redrawn every 30 s and when the app comes back (the view's tick).
import { store } from '../../lib/storage/store';
import { dayEntries } from '../../lib/water/amount';
import { nudge, nudgeGap } from '../../lib/water/nudge';
import { wpIsOn } from '../../lib/waterPlan/v1/diary';
import type { WaterNow } from './model';

export function Nudge({ w }: { w: WaterNow }) {
  const n = nudge({
    entries: dayEntries(store.data, w.todayKey),
    target: w.target,
    settings: store.settings,
    now: w.now,
    gap: nudgeGap(store.settings, store.data, w.now, w.target),
    wpOn: wpIsOn(store.settings),
    past: w.past,
  });
  return (
    <aside className="nudge hx-water-only" id="nudge" aria-live="polite" hidden={!n}>
      <i className="nudge-ic" aria-hidden="true"></i>
      <div>
        <div className="nudge-t" id="nudge-t">
          {n ? n.t : ''}
        </div>
        <div className="nudge-s" id="nudge-s">
          {n ? n.sub : ''}
        </div>
      </div>
    </aside>
  );
}
