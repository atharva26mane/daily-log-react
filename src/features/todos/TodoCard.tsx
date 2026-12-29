// Home to-do card (#todo-today) and the to-do strip (#todo-strip). Home places them; this folder owns them.
// Ports `row(t, today, true)`, `renderCard`, `renderStrip` and the Home swipe (index.html ~7622-7660, 7718-7762).
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { useUi } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { getTodayKey } from '../../lib/time/day';
import { rowTags, todoCard, todoStrip, type TodoItem } from '../../lib/todos';
import { TdBird } from './bird.svg';
import { IcCheck, IcList, IcPlus } from './icons';
import {
  doubleTap,
  drawnDone,
  isPastDay,
  openTodos,
  shownTodos,
  swipeDelete,
  swipeEdit,
  tickTodo,
  useTodoView,
  vibrate,
} from './model';

/** One row on the card: `<li class="td-item" data-id>`. */
function CardRow({ t, today, done }: { t: TodoItem; today: string; done: boolean }) {
  const tags = rowTags(t, today);
  return (
    <li className={'td-item' + (done ? ' is-done' : '')} data-id={t.id}>
      <button
        className="td-check"
        type="button"
        aria-label={t.done ? 'Mark not done' : 'Mark done'}
        aria-describedby={'td-card-text-' + t.id}
        onClick={() => {
          if (!doubleTap('tick:' + t.id)) tickTodo(t.id);
        }}
      >
        <IcCheck />
      </button>
      <span className="td-text" id={'td-card-text-' + t.id}>
        {t.text}
      </span>
      {tags.overdue && <span className="td-tag late">Overdue</span>}
      {tags.daily && <span className="td-tag daily">Daily</span>}
      {tags.time && <span className="td-tag">{tags.time}</span>}
    </li>
  );
}

let lastPct = 0;

/** `<section class="todo-card" id="todo-today">`: today's open to-dos with a progress bar. */
export function TodoCard() {
  useStore();
  useUi();
  useTodoView();
  const ref = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const now = new Date();
  const today = getTodayKey(now);
  const c = todoCard(shownTodos(), now, isPastDay());
  const from = lastPct;

  // The bar grows from the last width to the new one (two frames later, as the old code).
  useLayoutEffect(() => {
    if (!c.visible) {
      lastPct = 0;
      return;
    }
    lastPct = c.pct;
    const bar = barRef.current;
    if (!bar) return;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => {
        bar.style.width = c.pct + '%';
      });
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  });

  useSwipe(ref);

  if (!c.visible) return <section className="todo-card" id="todo-today" aria-label="To-do today" hidden ref={ref} />;
  return (
    <section className="todo-card" id="todo-today" aria-label="To-do today" ref={ref}>
      {!c.shown.length && <TdBird />}
      <div className="td-head">
        <IcList />
        <span className="td-title">{c.title}</span>
        <span className="td-count">{c.count}</span>
        <button className="td-add" type="button" data-open-sheet="1" aria-label="Add to-do" onClick={openTodos}>
          <IcPlus />
        </button>
      </div>
      <div
        className="td-bar"
        role="progressbar"
        aria-label="To-do progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={c.pct}
      >
        <i ref={barRef} style={{ width: from + '%' }} />
      </div>
      {c.allDoneText && (
        <div className="td-alldone">
          <IcCheck />
          <span>{c.allDoneText}</span>
        </div>
      )}
      <ul className="td-list">
        {c.shown.map((x) => (
          <CardRow key={x.id} t={x} today={today} done={drawnDone(x)} />
        ))}
        {c.doneShown.map((x) => (
          <CardRow key={x.id} t={x} today={today} done={drawnDone(x)} />
        ))}
      </ul>
      {c.extra > 0 && (
        <button className="td-more" type="button" data-open-sheet="1" onClick={openTodos}>
          +{c.extra} more
        </button>
      )}
    </section>
  );
}

/** Swipe a card row: left past 88 px deletes (5 s undo), right past 88 px opens it in the sheet. */
export function useSwipe(
  ref: RefObject<HTMLElement | null>,
  /** the to-do sheet of the living worlds uses it too, with its own row and its own "open this row" */
  sel = '.td-item[data-id]',
  onEdit: (id: string) => void = swipeEdit,
) {
  const edit = useRef(onEdit);
  useEffect(() => {
    edit.current = onEdit;
  });
  useEffect(() => {
    const card = ref.current;
    if (!card) return;
    let st: { li: HTMLElement; x: number; y: number; dx: number; on: boolean } | null = null;
    let last = 0;
    let buzzed = false;
    const start = (e: TouchEvent) => {
      const li = (e.target as Element).closest?.(sel) as HTMLElement | null;
      if (!li || e.touches.length !== 1) {
        st = null;
        return;
      }
      st = { li, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, on: false };
      buzzed = false;
    };
    const move = (e: TouchEvent) => {
      if (!st) return;
      const dx = e.touches[0].clientX - st.x;
      const dy = e.touches[0].clientY - st.y;
      if (!st.on) {
        if (Math.abs(dx) < 10) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          st = null;
          return;
        }
        st.on = true;
        st.li.classList.add('swiping', 'drag');
      }
      if (e.cancelable) e.preventDefault();
      st.dx = Math.max(-150, Math.min(150, dx));
      st.li.dataset.dir = st.dx < 0 ? 'del' : 'edit';
      st.li.style.setProperty('--sx', st.dx + 'px');
      const armed = Math.abs(st.dx) > 88;
      st.li.classList.toggle('armed', armed);
      if (armed && !buzzed) {
        buzzed = true;
        vibrate(8);
      } else if (!armed) buzzed = false;
    };
    const end = () => {
      if (!st || !st.on) {
        st = null;
        return;
      }
      const s = st;
      st = null;
      last = Date.now();
      s.li.classList.remove('drag');
      const act = Math.abs(s.dx) > 88 ? (s.dx < 0 ? 'del' : 'edit') : null;
      const id = s.li.dataset.id as string;
      s.li.style.setProperty('--sx', act === 'del' ? '-110%' : '0px');
      setTimeout(
        () => {
          s.li.classList.remove('swiping', 'armed');
          s.li.style.removeProperty('--sx');
          delete s.li.dataset.dir;
          if (act === 'del') swipeDelete(id);
          else if (act === 'edit') edit.current(id);
        },
        act ? 180 : 230,
      );
    };
    const click = (e: MouseEvent) => {
      if (Date.now() - last < 400) {
        e.stopPropagation();
        e.preventDefault();
      }
    };
    card.addEventListener('touchstart', start, { passive: true });
    card.addEventListener('touchmove', move, { passive: false });
    card.addEventListener('touchend', end, { passive: true });
    card.addEventListener('touchcancel', end, { passive: true });
    card.addEventListener('click', click, true);
    return () => {
      card.removeEventListener('touchstart', start);
      card.removeEventListener('touchmove', move);
      card.removeEventListener('touchend', end);
      card.removeEventListener('touchcancel', end);
      card.removeEventListener('click', click, true);
    };
  }, [ref, sel]);
}

/** `<button class="todo-strip" id="todo-strip">`: Tomorrow / This week / Later counts; opens the sheet. */
export function TodoStrip() {
  useStore();
  useUi();
  useTodoView();
  const s = todoStrip(shownTodos(), new Date(), isPastDay());
  return (
    <button
      className="todo-strip"
      id="todo-strip"
      type="button"
      aria-label="Open to-do list"
      hidden={!s.visible}
      onClick={openTodos}
    >
      {s.visible &&
        (s.empty ? (
          <>
            <IcList />
            <span>
              <span className="ts-main">{s.main}</span>
              <br />
              <span className="ts-sub">{s.sub}</span>
            </span>
            <IcPlus className="ts-plus" />
          </>
        ) : (
          <>
            <IcList />
            <span className="ts-main">{s.main}</span>
            {s.chips.length ? (
              <span className="ts-chips">
                {s.chips.map((c) => (
                  <b key={c}>{c}</b>
                ))}
              </span>
            ) : (
              <span className="ts-sub ts-plus">{s.sub}</span>
            )}
          </>
        ))}
    </button>
  );
}
