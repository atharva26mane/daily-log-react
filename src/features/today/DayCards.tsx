// #cards-container: one card per category with entries, the empty day, and "Add to another category".
// Ports renderMain's cards (old index.html ~4950-5035), the cards click handler (~5609-5621), the swipe with undo
// (~7228-7278), the p5 view-only banner (~10493) and the new-row slide-in (~7209-7225).
import { useLayoutEffect, useRef, useState, useEffect, type CSSProperties } from 'react';
import { ui } from '../../app/ui';
import { canEdit, EDIT_DAYS } from '../../lib/entries/entries';
import { categoryState } from '../../lib/categories/categories';
import { withGsap } from '../../lib/lazyGsap';
import { dayCards, freshIds, waterOpenAfter } from '../../lib/home/dayCards';
import { store } from '../../lib/storage/store';
import { addQuickWater, deleteById, onUndo, openAdd, openEdit, undoDelete } from './actions';
import { homeBus, reducedMotion, useHomeBus } from './homeBus';
import { useRowSwipe } from './useRowSwipe';
import { tooSoon } from './tapOnce';
import { OPEN_ENTRY_EVENT } from '../history/openDay';

const DROP = 'M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z';

/** Old rows flash pale blue as they slide in; the colour comes from the palette. */
function flashColors(): [string, string] | null {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--c-rgb-143-208-242-0p5').trim();
  const m = v.match(/^rgba\(([^)]*),\s*[\d.]+\)$/);
  if (!m) return null;
  return ['rgba(' + m[1] + ', 0.55)', 'rgba(' + m[1] + ', 0)'];
}

export function DayCards({ dayKey, past }: { dayKey: string; past: boolean }) {
  const bus = useHomeBus();
  const st = categoryState(store.settings);
  const v = dayCards(store.data, dayKey, st, past, bus.waterOpen);
  const ref = useRef<HTMLDivElement>(null);
  const lock = !canEdit(dayKey);

  useEffect(() => {
    document.body.classList.toggle('day-ro', lock);
  }, [lock]);
  useEffect(() => () => document.body.classList.remove('day-ro'), []);
  // History opened a water entry: unfold the long water list of that day (old window.__waterOpen)
  useEffect(() => {
    const f = (e: Event) => {
      const d = (e as CustomEvent<{ day?: string; water?: boolean }>).detail;
      if (d && d.water && d.day) homeBus.setWaterOpen(d.day);
    };
    window.addEventListener(OPEN_ENTRY_EVENT, f);
    return () => window.removeEventListener(OPEN_ENTRY_EVENT, f);
  }, []);

  useRowSwipe(
    ref,
    '.entry-item',
    () => canEdit(dayKey),
    (act, id) => (act === 'del' ? deleteById(id, dayKey) : openEdit(id)),
  );

  // new rows slide in with a soft highlight (not on the first draw of a day, not more than 3, not with calm motion)
  const seen = useRef<{ day: string; ids: string[] } | null>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const rows = Array.from(box.querySelectorAll<HTMLElement>('.entry-item'));
    const ids = rows.map((r) => r.dataset.id || '');
    const prev = seen.current && seen.current.day === dayKey ? seen.current.ids : null;
    seen.current = { day: dayKey, ids };
    const fresh = freshIds(prev, ids);
    if (!fresh || reducedMotion()) return;
    const cols = flashColors();
    rows
      .filter((r) => fresh.indexOf(r.dataset.id || '') >= 0)
      .forEach((r) =>
        withGsap((gsap) =>
          gsap.fromTo(
            r,
            { x: -14, opacity: 0, ...(cols ? { backgroundColor: cols[0] } : {}) },
            {
              x: 0,
              opacity: 1,
              ...(cols ? { backgroundColor: cols[1] } : {}),
              duration: 0.9,
              ease: 'power3.out',
              clearProps: 'transform,opacity,backgroundColor',
            },
          ),
        ),
      );
  });

  const onClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    const moreT = t.closest<HTMLElement>('.more-toggle');
    if (moreT) return homeBus.setWaterOpen(waterOpenAfter(moreT.dataset.more || '', dayKey));
    const add = t.closest<HTMLElement>('.card-add-btn, .chip-add');
    if (add) return openAdd(add.dataset.cat || null);
    const row = t.closest<HTMLElement>('.entry-item');
    if (row) return openEdit(row.dataset.id || '');
    const em = t.closest<HTMLElement>('[data-empty]');
    if (em) {
      if (em.dataset.empty === 'chat') ui.open('ai');
      else if (!tooSoon(em)) addQuickWater(250);
    }
  };

  // keyboard: Enter on a focused entry opens it, like a tap
  const onKeyDown = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (e.key === 'Enter' && t.classList.contains('entry-item')) openEdit(t.dataset.id || '');
  };

  return (
    <div id="cards-container" className="cards" ref={ref} onClick={onClick} onKeyDown={onKeyDown}>
      {lock && <div className="p5-ro">View only. This day is older than {EDIT_DAYS} days.</div>}
      {v.empty === 'past' && <div className="empty-state">Nothing was logged on this day.</div>}
      {v.empty === 'today' && (
        <div className="empty-state">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={DROP} />
          </svg>
          <b>A fresh day.</b> Nothing logged yet.
          <span className="empty-actions">
            <button type="button" className="empty-btn" data-empty="chat">
              Talk to AI
            </button>
            <button type="button" className="empty-btn ghost" data-empty="water">
              +250 ml water
            </button>
          </span>
        </div>
      )}
      {v.cards.map((c) => (
        <section className="card" key={c.id} style={{ '--c': c.color } as CSSProperties}>
          <div className="card-header">
            <h2 className="card-title">
              <i className="dot"></i>
              {c.name}
            </h2>
            {c.total !== null && <span className="card-total">{c.total}</span>}
            <button className="card-add-btn" data-cat={c.id} aria-label={'Add to ' + c.name}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>
          {c.note !== null && <div className="card-note">{c.note}</div>}
          {c.count > 0 && c.more && (
            <button type="button" className="more-toggle" data-more={c.more.more}>
              {c.more.label}
            </button>
          )}
          {c.count > 0 && (
            <ul className="entries">
              {c.rows.map((e) => (
                <li className="entry-item" data-id={e.id} key={e.id} tabIndex={0}>
                  <span className="entry-time">{e.time}</span>
                  <span className="entry-text">{e.text}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {v.chips.length > 0 && (
        <section className="more">
          <h2 className="more-title">Add to another category</h2>
          <div className="chips">
            {v.chips.map((c) => (
              <button className="chip-add" data-cat={c.id} key={c.id} style={{ '--c': c.color } as CSSProperties}>
                <i className="dot"></i>
                {c.name}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** #undo-bar: "Entry deleted" with Undo for 5 s (old block ~7235). */
export function UndoBar() {
  const [show, setShow] = useState(false);
  useEffect(() => onUndo(setShow), []);
  return (
    <div id="undo-bar" className={show ? 'show' : undefined} role="status" aria-hidden={!show}>
      <span>Entry deleted</span>
      <button type="button" onClick={undoDelete} tabIndex={show ? 0 : -1}>
        Undo
      </button>
    </div>
  );
}
