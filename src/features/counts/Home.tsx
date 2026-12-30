// The Counters card on Home (worlds and the previous design): only when there is at least one counter.
// One row per counter: a quick button per mark, and its name opens the board.
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { haptic, Icon, showToast } from '../../components/kit';
import { counters, markCounts } from '../../lib/track/counters';
import { getTodayKey } from '../../lib/time/day';
import { useNow } from '../today/homeBus';
import { tapMark } from './actions';
import './home.css';

export function CountsHome() {
  const { settings } = useStore();
  const k = getTodayKey(useNow(30000));
  const list = counters(settings);
  if (!list.length) return null;
  return (
    <section className="ds-card cn-home" id="cn-home" aria-label="Counters">
      {list.map((c) => {
        const n = markCounts(settings, c, k);
        return (
          <div className="cn-home-row" key={c.id} data-counter={c.id}>
            <button type="button" className="cn-home-open" aria-label={'Open ' + c.name} onClick={() => ui.open('counter', c.id)}>
              <b>{c.name}</b>
              <Icon name="caret-right" />
            </button>
            <div className="cn-home-marks">
              {c.marks.map((m, i) => (
                <button
                  type="button"
                  key={m.id}
                  className="cn-mark"
                  data-tone={m.tone}
                  aria-label={c.name + ': ' + m.label + ', ' + n[i] + ' today'}
                  onClick={() => {
                    haptic('tap');
                    const undo = tapMark(c.id, i);
                    if (undo) showToast('Marked ' + m.label, { action: 'Undo', onAction: undo });
                  }}
                >
                  <span>{m.label}</span>
                  <b>{n[i]}</b>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
