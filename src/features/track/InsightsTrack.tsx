// Insights additions for the new features (ask E, Part B): under the Weight trend, the week average, the change
// against last month and a Log weight button; under the Sleep trend, yesterday's caffeine and the sleep insights
// (from 7 nights on, plain words, no medical claims).
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Button } from '../../components/kit';
import { getTodayKey, shiftDateKey } from '../../lib/time/day';
import { cafCutoff, cafDay, cafLine } from '../../lib/track/caffeine';
import { SLEEP_NOTE, sleepInsights } from '../../lib/track/sleepInsights';
import { weightStats } from '../../lib/track/weight';
import './track.css';

export function TrackInsights({ tab }: { tab: string }) {
  const s = useStore();
  const now = new Date();
  if (tab === 'weight') {
    const w = weightStats(s.data, now);
    return (
      <div className="tk-ins" id="tk-ins-weight">
        {w.weekLine && <p className="ix-note">{w.weekLine}.</p>}
        {w.monthLine && <p className="ix-note">{w.monthLine}.</p>}
        <Button variant="outline" id="tk-ins-logw" icon="scale" onClick={() => ui.open('weight')}>
          Log weight
        </Button>
      </div>
    );
  }
  if (tab !== 'sleep') return null;
  const yest = shiftDateKey(getTodayKey(now), -1);
  const caf = cafLine(cafDay(s.data, yest, cafCutoff(s.settings)));
  const si = sleepInsights(s.data, s.settings, now);
  return (
    <div className="tk-ins" id="tk-ins-sleep">
      {caf && (
        <p className="ix-note" id="tk-ins-caf">
          Yesterday: {caf}.
        </p>
      )}
      <h3 className="ix-sec">What goes with your better nights</h3>
      {si.wait ? (
        <p className="ix-note" id="tk-ins-wait">
          {si.wait}
        </p>
      ) : (
        <ul className="tk-ins-list" id="tk-ins-lines">
          {si.lines.map((l) => (
            <li key={l}>{keepTogether(l)}</li>
          ))}
        </ul>
      )}
      <p className="tk-note">{SLEEP_NOTE}</p>
    </div>
  );
}

/** "1 h 40 min" stays on one line: a no-break space after each number and between the parts. */
function keepTogether(t: string): string {
  return t.replace(/(\d+) (h|min)\b/g, '$1\u00a0$2').replace(/(\u00a0h) (\d)/g, '$1\u00a0$2');
}
