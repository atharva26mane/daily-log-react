// The one place that logs "water N ml now": Home, the Water tab and the + sheet all call this, so the "does it count
// in the open bottle?" question (asked once per bottle) works the same everywhere.
import { toast } from '../components/toast';
import { showToast } from '../components/kit';
import { store } from '../lib/storage/store';
import { getTodayKey, type DayKey } from '../lib/time/day';
import { paceOpen } from '../lib/water/bottlePace';
import { quickWaterEntry, quickWaterToast } from '../lib/water/quick';
import { schedSoon } from './native';
import { ui } from './ui';

/** "water N ml" now, on the day shown; toast "Added N ml". */
export function addQuickWater(ml: number, from?: { at: Date; id: string }): void {
  // from: a log made elsewhere (the watch) keeps its own time and id, and goes to the day it happened
  const now = from?.at ?? new Date();
  const today = getTodayKey(from ? new Date() : now);
  const key: DayKey = from ? getTodayKey(from.at) : ui.day || today;
  const e = quickWaterEntry(ml, now);
  if (from) e.id = from.id;
  // a bottle is open: this water counts in it, unless the person kept it apart
  const open = key === today ? paceOpen(store.settings.bottleOpen, now.getTime()) : null;
  const apart = open?.mix === 'apart';
  if (apart) e.apart = true;
  const ask = !!open && !open.mix;
  const list = Array.isArray(store.data[key]) ? store.data[key] : [];
  store.commit({
    data: { ...store.data, [key]: [...list, e] },
    ...(ask ? { settings: { ...store.settings, bottleOpen: { ...open, mix: 'in' as const } } } : {}),
  });
  if (ask) {
    showToast('Added ' + ml + ' ml, counted in your bottle', {
      action: 'Keep it apart',
      duration: 6000,
      onAction: () => keepApart(key, e.id),
    });
    return;
  }
  toast(apart ? 'Added ' + ml + ' ml (apart from your bottle)' : quickWaterToast(ml));
}

/** "Keep it apart": this water and the rest of this bottle's quick water no longer count in the bottle. */
function keepApart(key: DayKey, id: string): void {
  const list = Array.isArray(store.data[key]) ? store.data[key] : [];
  const o = store.settings.bottleOpen;
  store.commit({
    data: { ...store.data, [key]: list.map((x) => (x.id === id ? { ...x, apart: true as const } : x)) },
    ...(o ? { settings: { ...store.settings, bottleOpen: { ...o, mix: 'apart' as const } } } : {}),
  });
  schedSoon();
  toast('Kept apart from your bottle');
}
