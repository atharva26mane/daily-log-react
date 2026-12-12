// What the History tab keeps between visits, like the old module variables (cal, sel) and the search inputs that
// stayed in the page. Its own small file so Home can pick a day (showDay.ts) without loading the History tab.
import type { CalMonth, RangeKind } from '../../lib/history';

export const keep: {
  cal: CalMonth | null;
  sel: string | null;
  bw: RangeKind;
  q: string;
  cat: string;
  from: string;
  to: string;
} = { cal: null, sel: null, bw: 'week', q: '', cat: '', from: '', to: '' };
