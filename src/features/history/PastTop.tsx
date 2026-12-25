// The top of a past day in the living worlds: a scenery band with the day and two clear ways back (History, Today).
// Same ids as the previous header (features/today/Header.tsx). The rest of the page is the previous layout.
import { ui } from '../../app/ui';
import { Button, PageHeader } from '../../components/kit';
import { shortDate, weekdayLong } from '../../lib/time/day';
import { WorldBand } from '../worlds/band';
import './past.css';

export function PastTop({ dayKey }: { dayKey: string }) {
  return (
    <div className="hist-past ds-body">
      <WorldBand
        screen="history"
        title={
          <PageHeader
            title={<span id="header-date">{weekdayLong(dayKey)}</span>}
            sub={<span id="header-label">{'Past day, ' + shortDate(dayKey)}</span>}
          />
        }
      >
        <div className="hist-past-nav" id="past-actions">
          <Button variant="ghost" icon="caret-left" id="back-to-history-btn" onClick={() => ui.setTab('history')}>
            Back to History
          </Button>
          <Button variant="ghost" id="back-to-today-btn" onClick={() => ui.setDay(null)}>
            Today
          </Button>
        </div>
      </WorldBand>
    </div>
  );
}
