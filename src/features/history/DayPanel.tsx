// The picked day: its logged entries in time order (today's too, since Home no longer lists them) and the one main
// button. Within the edit window a line opens its edit sheet on tap or a swipe right, and a swipe left deletes it
// with Undo; older days are view only and a line opens the day.
import { useEffect, useRef, type CSSProperties } from 'react';
import { useStore } from '../../app/useStore';
import { setData } from '../../app/actions';
import { ui } from '../../app/ui';
import { Button, Card, enter, SwipeList, SwipeRow } from '../../components/kit';
import { categoryColor, categoryName, categoryState, type CategoryState } from '../../lib/categories/categories';
import { removeEntry, restoreEntry, type DeletedEntry } from '../../lib/entries/entries';
import { dayPanel, getWaterTotal } from '../../lib/history';
import { store } from '../../lib/storage/store';
import type { Entry } from '../../lib/storage/types';
import { cafCutoff, cafDay, cafLine } from '../../lib/track/caffeine';
import { habitsOn } from '../../lib/track/habits';
import { openDay } from './openDay';

const cVar = (c: string) => ({ '--c': c }) as CSSProperties;

export function DayPanel({ sel }: { sel: string | null }) {
  const s = useStore();
  const box = useRef<HTMLDivElement>(null);
  // a short rise when another day is picked
  useEffect(() => {
    if (sel && box.current) enter(box.current.querySelectorAll('li, .ds-swipe'), { stagger: 20 });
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
        ) : p.viewOnly ? (
          <ul className="hist-list hist-line">
            {p.entries.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  className="hist-row"
                  data-open={sel}
                  data-id={e.id}
                  onClick={() => openDay(sel, e.id)}
                >
                  <EntryLine e={e} cats={cats} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <SwipeList className="hist-line" id="p5-line">
              {p.entries.map((e) => (
                <EntryRow key={e.id} day={sel} e={e} cats={cats} />
              ))}
            </SwipeList>
            <p className="hist-note hist-hint">Tap a line to edit it. Swipe left to delete.</p>
          </>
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

/** Time, category and text of one line. */
function EntryLine({ e, cats }: { e: Entry; cats: CategoryState }) {
  return (
    <>
      <span className="hist-meta">
        {e.time ? <span>{e.time}</span> : null}
        <span className="hist-cat" style={cVar(categoryColor(cats, e.cat))}>
          <i />
          {categoryName(cats, e.cat)}
        </span>
      </span>
      <span className="hist-tx">{e.text}</span>
    </>
  );
}

/** One line of an editable day: tap or swipe right to edit, swipe left to delete (Undo in the toast). */
function EntryRow({ day, e, cats }: { day: string; e: Entry; cats: CategoryState }) {
  const undo = useRef<DeletedEntry | null>(null);
  const edit = () => ui.open('entry', { day, id: e.id });
  return (
    <SwipeRow
      rowKey={day + '/' + e.id}
      dataId={e.id}
      deletedText="Entry deleted"
      onEdit={edit}
      onDelete={() => {
        const r = removeEntry(store.data, day, e.id);
        if (!r) return;
        undo.current = r.undo;
        setData(r.data);
      }}
      onUndo={() => {
        if (undo.current) setData(restoreEntry(store.data, undo.current));
        undo.current = null;
      }}
    >
      <button type="button" className="hist-row" data-id={e.id} data-edit={day} onClick={edit}>
        <EntryLine e={e} cats={cats} />
      </button>
    </SwipeRow>
  );
}
