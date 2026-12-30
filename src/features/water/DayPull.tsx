// Pull down on the today page for the "Your day" timeline (#pd-back, #pd). Port of old index.html
// dayRows / drawPd / pdSet / pdOpen / pdClose and the touch handlers (10198-10251), static markup 3042-3048.
import { useEffect, useRef, useState } from 'react';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { categoryState, findCategory } from '../../lib/categories/categories';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { dayEntries, getWaterTotal } from '../../lib/water/amount';
import {
  dayList,
  dayRows,
  DAY_EMPTY,
  daySummary,
  PULL_OPEN_PX,
  pullHint,
  type PlanDrink,
} from '../../lib/water/dayTimeline';
import { nowMinOf } from '../../lib/waterPlan/v1/util';
import { isPast } from './actions';
import { buzz } from './fx';
import { v1Today } from './model';
import { WC } from './palette.svg';

function rowsNow() {
  const now = new Date();
  const key = getTodayKey(now);
  const nowMin = nowMinOf(now);
  let planUpcoming: PlanDrink[] = [];
  try {
    const T = v1Today(now);
    if (T)
      planUpcoming = T.L.upcoming.map((s) => ({ at: s.at, amt: (s.amt as number) || 0, kind: s.kind, label: s.label }));
  } catch {
    planUpcoming = [];
  }
  const r = store.settings.reminders;
  const rows = dayRows({
    key,
    entries: dayEntries(store.data, key),
    planUpcoming,
    todos: store.settings.todos || [],
    reminders: (r && r.custom) || [],
    nowMin,
  });
  const cs = categoryState(store.settings);
  const list = dayList(rows, nowMin, (id) => findCategory(cs, id)?.name);
  const es = dayEntries(store.data, key);
  return { list, sum: daySummary(getWaterTotal(es, store.settings), store.waterTarget, es.length) };
}

export function DayPull() {
  useStore();
  const pd = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false); // pd.hidden === false
  const [open, setOpen] = useState(false); // pd.classList 'open'
  const [backOn, setBackOn] = useState(false);
  const [backShown, setBackShown] = useState(false);
  const [hint, setHint] = useState(pullHint(0));
  const st = useRef({ open: false, shown: false });
  st.current.open = open;
  st.current.shown = shown;

  const set = (y: number, anim: boolean) => {
    const el = pd.current;
    if (!el) return;
    el.style.transition = anim ? 'transform 380ms cubic-bezier(0.32, 0.72, 0, 1)' : 'none';
    el.style.transform = 'translateY(' + y + 'px)';
  };
  const doOpen = () => {
    setShown(true);
    setBackShown(true);
    setOpen(true);
    st.current.open = true;
    requestAnimationFrame(() => {
      set(0, true);
      setBackOn(true);
    });
    buzz(10);
  };
  const doClose = () => {
    const el = pd.current;
    if (!el || !st.current.shown) return;
    set(-el.offsetHeight - 20, true);
    setBackOn(false);
    setOpen(false);
    st.current.open = false;
    setTimeout(() => {
      if (!st.current.open) {
        setShown(false);
        setBackShown(false);
      }
    }, 400);
  };

  useEffect(() => {
    let P: { y: number; x: number; pull: number; on: boolean } | null = null;
    const start = (e: TouchEvent) => {
      if (isPast() || window.scrollY > 0 || st.current.open || ui.openNames().length || e.touches.length !== 1) return;
      if (document.querySelector('.overlay.open')) return;
      const ms = document.getElementById('main-screen');
      const t = e.target as Element | null;
      // the living worlds have no #main-screen: their Home and Water scenes open the day panel the same way
      const world = ms ? null : t?.closest('#world, #world-water');
      if (!t || (ms ? !ms.classList.contains('active') || !ms.contains(t) : !world)) return;
      if (t.closest(world ? 'input, textarea' : '#tank, input, textarea, .wp-card, .wp-tl')) return;
      P = { y: e.touches[0].clientY, x: e.touches[0].clientX, pull: 0, on: false };
    };
    const move = (e: TouchEvent) => {
      if (!P) return;
      const el = pd.current;
      if (!el) return;
      // the scene is being poured from (held, then dragged): not a pull
      if (!P.on && document.querySelector('.ww-hero.pouring')) {
        P = null;
        return;
      }
      const dy = e.touches[0].clientY - P.y;
      const dx = Math.abs(e.touches[0].clientX - P.x);
      if (!P.on) {
        if (dy > 12 && dy > dx * 1.5 && window.scrollY <= 0) {
          P.on = true;
          el.hidden = false; // shown now so it can be measured, like the old code
          setShown(true);
          set(-el.offsetHeight, false);
        } else if (dy < -4 || dx > 14) {
          P = null;
          return;
        } else return;
      }
      e.preventDefault();
      P.pull = Math.max(0, dy - 12);
      const H = el.offsetHeight;
      set(Math.min(0, -H + P.pull * 0.9), false);
      setHint(pullHint(P.pull));
    };
    const end = () => {
      if (!P) return;
      const p = P;
      P = null;
      if (!p.on) return;
      if (p.pull > PULL_OPEN_PX) doOpen();
      else {
        const el = pd.current;
        if (el) set(-el.offsetHeight - 20, true);
        setTimeout(() => {
          if (!st.current.open) setShown(false);
        }, 400);
      }
    };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', move, { passive: false });
    document.addEventListener('touchend', end);
    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // swipe up 60 px on the panel closes it
  const sw = useRef<number | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const v = shown ? rowsNow() : null;
  return (
    <>
      <div id="pd-back" hidden={!backShown} className={backOn ? 'on' : ''} onClick={doClose}></div>
      <section
        id="pd"
        ref={pd}
        role="dialog"
        aria-label="Your day so far"
        hidden={!shown}
        className={open ? 'open' : ''}
        onTouchStart={(e) => {
          sw.current = e.touches[0].clientY;
        }}
        onTouchEnd={(e) => {
          if (
            sw.current !== null &&
            e.changedTouches[0].clientY - sw.current < -60 &&
            (list.current?.scrollTop || 0) <= 0
          )
            doClose();
          sw.current = null;
        }}
      >
        <div className="pd-head">
          <h2>Your day</h2>
          <button type="button" id="pd-close" onClick={doClose}>
            Close
          </button>
        </div>
        <p id="pd-sum">{v ? v.sum : ''}</p>
        <ul id="pd-list" ref={list}>
          {v ? (
            v.list.length ? (
              v.list.map((r, i) =>
                r.now ? (
                  <li key={i} className="pd-now">
                    <span>{r.time}</span>
                    <b>Now</b>
                  </li>
                ) : (
                  <li key={i} className={'pd-r' + (r.later ? ' later' : '')}>
                    <span className="pd-time">{r.time}</span>
                    <i style={{ background: (WC.dot as Record<string, string>)[r.kind] || WC.dotDefault }}></i>
                    <span className="pd-c">
                      <small>{r.label}</small>
                      {r.text}
                    </span>
                  </li>
                ),
              )
            ) : (
              <li className="pd-empty">{DAY_EMPTY}</li>
            )
          ) : null}
        </ul>
        <div className="pd-grab" aria-hidden="true"></div>
        <p id="pd-hint">{hint}</p>
      </section>
    </>
  );
}
