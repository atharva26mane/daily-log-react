// Month calendar (new file in the History folder: the kit has no month grid yet, so R0 can move it into the kit
// later). Same behaviour as before: previous / next month, swipe left or right 50 px, a day with a dot per
// category, a ring on today, a tint on a day that met the water goal, future days off.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useStore } from '../../app/useStore';
import { Card, haptic, IconButton, pop } from '../../components/kit';
import { categoryColor, categoryState } from '../../lib/categories/categories';
import { DOWS, monthGrid, stepMonth, swipeNav, type CalMonth } from '../../lib/history';
import { getTodayKey, keyToDate } from '../../lib/time/day';
import { keep } from './keep';

function reduced(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

const cVar = (c: string) => ({ '--c': c }) as CSSProperties;

export function MonthGrid({ sel, onSel }: { sel: string | null; onSel: (k: string) => void }) {
  const s = useStore();
  const now = new Date();
  const td = keyToDate(getTodayKey(now));
  const [cal, setCal] = useState<CalMonth>(() => keep.cal || { y: td.getFullYear(), m: td.getMonth() });
  const [slide, setSlide] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const cats = categoryState(s.settings);
  const g = monthGrid(
    cal,
    { data: s.data, target: s.waterTarget, categoryIds: cats.categories.map((c) => c.id), selected: sel },
    now,
  );
  const nav = (d: number) => {
    if (d < 0 ? !g.canPrev : !g.canNext) return;
    const next = stepMonth(cal, d);
    keep.cal = next;
    setCal(next);
    setSlide(d > 0 ? 'l' : 'r');
  };
  // Swipe left / right 50 px changes the month (same as pressing the arrow).
  const navRef = useRef(nav);
  navRef.current = nav;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let sx = 0;
    let sy = 0;
    let on = false;
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        on = false;
        return;
      }
      on = true;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
    };
    const end = (e: TouchEvent) => {
      if (!on) return;
      on = false;
      const t = e.changedTouches[0];
      const d = swipeNav(t.clientX - sx, t.clientY - sy);
      if (d) {
        haptic('tick');
        navRef.current(d);
      }
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchend', end, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchend', end);
    };
  }, []);

  return (
    <Card id="p5-cal" aria-label="Calendar">
      <div ref={box}>
        <div className="hist-cal-head">
          <IconButton
            icon="caret-left"
            label="Previous month"
            variant="plain"
            data-nav="-1"
            disabled={!g.canPrev}
            onClick={() => nav(-1)}
          />
          <h2>{g.title}</h2>
          <IconButton
            icon="caret-right"
            label="Next month"
            variant="plain"
            data-nav="1"
            disabled={!g.canNext}
            onClick={() => nav(1)}
          />
        </div>
        <div
          key={cal.y * 12 + cal.m}
          className={'hist-grid' + (slide && !reduced() ? ' slide-' + slide : '')}
          role="grid"
        >
          {DOWS.map((d) => (
            <div className="hist-dow" aria-hidden="true" key={d}>
              {d}
            </div>
          ))}
          {Array.from({ length: g.lead }, (_, i) => (
            <span className="hist-d pad" key={'pad' + i} />
          ))}
          {g.cells.map((c) => (
            <button
              key={c.k}
              type="button"
              className={
                'hist-d' +
                (c.met ? ' met' : '') +
                (c.today ? ' today' : '') +
                (c.sel ? ' sel' : '') +
                (c.fut ? ' fut' : '')
              }
              data-k={c.k}
              aria-label={c.label}
              disabled={c.fut || undefined}
              aria-pressed={c.sel ? 'true' : 'false'}
              onClick={(e) => {
                haptic('tick');
                pop(e.currentTarget);
                setSlide('');
                onSel(c.k);
              }}
            >
              {c.d}
              <span className="hist-dots">
                {c.dots.map((id) => (
                  <i key={id} style={cVar(categoryColor(cats, id))} />
                ))}
              </span>
            </button>
          ))}
        </div>
        <div className="hist-legend">
          <span>
            <i className="dot" />
            has entries
          </span>
          <span>
            <i />
            water goal met
          </span>
        </div>
      </div>
    </Card>
  );
}
