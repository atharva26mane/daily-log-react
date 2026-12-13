// section#shore: "Your week" on the Water tab, the week of shells (old index.html ~1922-1937). Behaviour: shell tap
// opens that day, shells and texts per theme. The old crab / sea / drips scene was never visible on this tab and is gone.
import { readTheme } from '../../app/body';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Card } from '../../components/kit';
import { shoreTexts } from '../../lib/settings/theme';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { shells } from '../../lib/water/tank';
import { reducedMotion, useNow } from './homeBus';

export function Shore({ dayKey }: { dayKey: string }) {
  useStore();
  const now = useNow(60000);
  const goal = store.waterTarget;
  const list = shells(store.data, getTodayKey(now), dayKey, goal);
  const tx = shoreTexts(readTheme());
  const onShell = (key: string) => {
    ui.setDay(key === getTodayKey() ? null : key);
    window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  return (
    <section className="shore" id="shore">
      <Card className="shore-inner" title={tx.title}>
        <p className="shore-sub ds-caption">{tx.sub}</p>
        <div className="shells" id="shells">
          {list.map((s) => (
            <button
              key={s.key}
              className={'shell' + (s.met ? ' met' : '') + (s.empty ? ' empty' : '') + (s.sel ? ' sel' : '')}
              data-date={s.key}
              aria-label={s.label}
              onClick={() => onShell(s.key)}
            >
              <svg viewBox="0 0 40 42" aria-hidden="true">
                <path
                  className="sh-body"
                  d="M20 36 C8 33 3 22 7 13 C10 7 16 4 20 4 C24 4 30 7 33 13 C37 22 32 33 20 36Z"
                />
                <path className="sh-rib" d="M20 36 L20 7 M20 36 L11 10 M20 36 L29 10 M20 36 L6 19 M20 36 L34 19" />
                <path className="sh-base" d="M15 36 h10 l-2 4 h-6z" />
              </svg>
              <span className="s-day">{s.day}</span>
              <span className="s-ml">{s.ml}</span>
            </button>
          ))}
        </div>
      </Card>
    </section>
  );
}
