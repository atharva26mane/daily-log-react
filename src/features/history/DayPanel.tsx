// The picked day: its logged entries (today's too, since Home no longer lists them) and the one main button.
import { useEffect, useRef, type CSSProperties } from 'react';
import { useStore } from '../../app/useStore';
import { Button, Card, enter } from '../../components/kit';
import { categoryColor, categoryName, categoryState } from '../../lib/categories/categories';
import { dayPanel, getWaterTotal } from '../../lib/history';
import { cafCutoff, cafDay, cafLine } from '../../lib/track/caffeine';
import { habitsOn } from '../../lib/track/habits';
import { openDay } from './openDay';

const cVar = (c: string) => ({ '--c': c }) as CSSProperties;

export function DayPanel({ sel }: { sel: string | null }) {
  const s = useStore();
  const box = useRef<HTMLDivElement>(null);
  // a short rise when another day is picked
  useEffect(() => {
    if (sel && box.current) enter(box.current.querySelectorAll('li'), { stagger: 20 });
  }, [sel]);
  if (!sel) return <Card id="p5-day" aria-live="polite" hidden />;
  const cats = categoryState(s.settings);
  const p = dayPanel(sel, s.data, new Date(), getWaterTotal);
  return (
    <Card id="p5-day" aria-live="polite" title={p.head}>
      <div ref={box}>
        <p className="hist-sub">{p.sub}</p>
        <DayExtras k={sel} />
        {p.empty ? (
          <p className="hist-note">{p.empty}</p>
        ) : (
          <ul className="hist-list">
            {p.entries.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  className="hist-row"
                  data-open={sel}
                  data-id={e.id}
                  onClick={() => openDay(sel, e.id)}
                >
                  <span className="hist-meta">
                    {e.time ? <span>{e.time}</span> : null}
                    <span className="hist-cat" style={cVar(categoryColor(cats, e.cat))}>
                      <i />
                      {categoryName(cats, e.cat)}
                    </span>
                  </span>
                  <span className="hist-tx">{e.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {p.viewOnly && <p className="hist-note">{p.viewOnly}</p>}
        <Button variant="primary" block className="hist-card-act" data-open={sel} onClick={() => openDay(sel)}>
          {p.button}
        </Button>
      </div>
    </Card>
  );
}

/** Habits done that day ("Habits: 2 of 3 done, Walk, Read") and the caffeine line, when there are any. */
function DayExtras({ k }: { k: string }) {
  const s = useStore();
  const hs = habitsOn(s.settings, k);
  const done = hs.filter((x) => x.done).map((x) => x.h.name);
  const caf = cafLine(cafDay(s.data, k, cafCutoff(s.settings)));
  if (!hs.length && !caf) return null;
  return (
    <>
      {hs.length > 0 && (
        <p className="hist-sub" id="p5-habits">
          Habits: {done.length} of {hs.length} done{done.length ? ', ' + done.join(', ') : ''}
        </p>
      )}
      {caf && (
        <p className="hist-sub" id="p5-caf">
          {caf[0].toUpperCase() + caf.slice(1)}
        </p>
      )}
    </>
  );
}
