// What the History tab keeps between visits, like the old module variables (cal, sel) and the search inputs that
// stayed in the page. Its own small file so Home can pick a day (showDay.ts) without loading the History tab.
import type { CalMonth, RangeKind } from '../../lib/history';

export const keep: {
  /** The month on show; null = the month of today (it moves on by itself when a new month starts). */
  cal: CalMonth | null;
  sel: string | null;
  /** The picked day is "today": it moves on to the new day at 4 AM while the app stays open. */
  selToday: boolean;
  bw: RangeKind;
  q: string;
  cat: string;
  from: string;
  to: string;
} = { cal: null, sel: null, selToday: false, bw: 'week', q: '', cat: '', from: '', to: '' };
