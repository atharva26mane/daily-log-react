// "Today’s water walk" card under the wp2 plan card, and its full-day sheet "Today’s water plan".
// Port of old index.html water walk (13477-13597: statusLine, paintText, mount, refresh, loop,
// drawSheet, openSheet, closeSheet). The picture is built by walkScene.svg.tsx.
import { useEffect, useRef, useState } from 'react';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Icon, haptic } from '../../components/kit';
import { Overlay } from '../../components/Overlay';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { nowMinOf } from '../../lib/waterPlan/v1/util';
import type { Wp2PlanOn } from '../../lib/waterPlan/v2/engine';
import {
  cardAria,
  drinkChange,
  drinkW,
  K,
  model,
  PILL,
  RATE,
  sheetFoot,
  sheetRows,
  sheetRowTime,
  sheetWhy,
  SHEET_TITLE,
  startDrink,
  statusLine,
  type WalkModel,
} from '../../lib/waterPlan/walk';
import { addQuickWater, closeOtherSheets } from './actions';
import { calm } from './fx';
import { useOnce } from './once';
import type { WaterNow } from './model';
import { resetStatic, sceneSvg, type WalkAnim } from './walkScene.svg';
import { useTick } from './state';

interface Anim extends WalkAnim {
  ready: boolean;
  vis: boolean;
  raf: number;
  last: number;
  acc: number;
}
/** The walker state (old S), kept across renders; the sheet reads the same plan and model. */
const S: { a: Anim | null; lastDrunk: number | null; lastKey: string; key: string } = {
  a: null,
  lastDrunk: null,
  lastKey: '',
  key: '',
};

function drinkingNow(): boolean {
  const a = S.a;
  return !!(a && a.act && performance.now() - a.act.t0 < a.act.dur);
}

export function WalkCard({ w, P }: { w: WaterNow; P: Wp2PlanOn | null }) {
  useTick(20000); // old setInterval(refresh, 20000)
  const show = !!P && !w.past;
  const card = useRef<HTMLElement>(null);
  const scene = useRef<HTMLSpanElement>(null);
  const [, setPaint] = useState(0);
  const [sr, setSr] = useState('');
  const key = w.todayKey;

  function draw(t: number) {
    if (S.a && scene.current) scene.current.innerHTML = sceneSvg(S.a, store.settings, t, calm);
  }
  function kick() {
    const a = S.a;
    if (calm || !a || a.raf || !a.vis || document.hidden || !card.current || card.current.hidden) return;
    a.last = performance.now();
    a.raf = requestAnimationFrame(loop);
  }
  function loop(t: number) {
    const a = S.a;
    if (!a) return;
    a.raf = 0;
    if (!a.vis || document.hidden || !card.current || card.current.hidden) return;
    const dt = Math.min(0.1, (t - a.last) / 1000);
    a.last = t;
    a.acc += dt;
    const wanted = a.M.k === 'done' ? 'walk' : a.M.k;
    let rate = 0;
    (Object.keys(a.w) as (keyof WalkAnim['w'])[]).forEach((p) => {
      a.w[p] += ((p === wanted ? 1 : 0) - a.w[p]) * Math.min(1, dt * 4);
      rate += RATE[p] * a.w[p];
    });
    a.weat += ((a.M.meal ? 1 : 0) - a.weat) * Math.min(1, dt * 3);
    const wd = drinkW(a.act, t);
    rate = rate * (1 - Math.max(a.weat, wd)) + RATE.eat * a.weat + RATE.drink * wd;
    a.phase += dt * rate * Math.PI * 2;
    if (a.act && t - a.act.t0 > a.act.dur) {
      a.act = null;
      setPaint((n) => n + 1);
    }
    if (a.acc > 1 / K.FPS) {
      a.acc = 0;
      a.now = nowMinOf(new Date());
      a.M = model(store.data, store.settings, a.P, a.now, S.key);
      draw(t);
    }
    a.raf = requestAnimationFrame(loop);
  }

  // refresh (old refresh(), run after every redraw)
  useEffect(() => {
    if (!show || !P) {
      if (S.a && S.a.raf) cancelAnimationFrame(S.a.raf);
      if (S.a) S.a.raf = 0;
      S.lastDrunk = null;
      if (ui.isOpen('water-walk')) ui.close('water-walk');
      return;
    }
    if (S.lastKey !== key) {
      S.lastKey = key;
      S.lastDrunk = null;
    }
    S.key = key;
    const now = nowMinOf(new Date());
    const M = model(store.data, store.settings, P, now, key);
    if (!S.a)
      S.a = {
        P,
        M,
        now,
        w: { walk: 1, slow: 0, run: 0, tired: 0 },
        weat: 0,
        act: null,
        phase: 0,
        ready: false,
        vis: true,
        raf: 0,
        last: 0,
        acc: 0,
      };
    const a = S.a;
    a.P = P;
    a.now = now;
    a.M = M;
    const ch = drinkChange(S.lastDrunk, P.drunk);
    if (ch === 'start') a.act = startDrink(S.lastDrunk as number, P.drunk, performance.now(), calm);
    else if (ch === 'reset') a.act = null;
    S.lastDrunk = P.drunk;
    if (!a.ready) {
      a.ready = true;
      const k0 = M.k === 'done' ? 'walk' : M.k;
      (Object.keys(a.w) as (keyof WalkAnim['w'])[]).forEach((k) => {
        a.w[k] = k === k0 ? 1 : 0;
      });
      a.weat = M.meal ? 1 : 0;
    }
    draw(performance.now());
    kick();
  });

  // paused when off screen or the page is hidden
  useEffect(() => {
    const el = card.current;
    let io: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((es) => {
        if (!S.a) return;
        S.a.vis = es[es.length - 1].isIntersecting;
        if (S.a.vis) kick();
      });
      io.observe(el);
    }
    const vis = () => {
      if (!document.hidden) resetStatic();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', vis);
      if (S.a && S.a.raf) cancelAnimationFrame(S.a.raf);
      if (S.a) S.a.raf = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const M: WalkModel | null = show && P ? model(store.data, store.settings, P, nowMinOf(new Date()), key) : null;
  const l = P && M ? statusLine(P, M, drinkingNow()) : null;
  const lt = l ? l.t : '';
  useEffect(() => {
    if (lt && lt !== sr) setSr(lt);
  }, [lt, sr]);

  return (
    <section ref={card} className="ds-card wr-walk" id="wt-card" hidden={!show} aria-label="Water walk">
      <button
        type="button"
        className="wt-open"
        id="wt-open"
        aria-haspopup="dialog"
        aria-label={l ? cardAria(l) : undefined}
        onClick={() => {
          if (!show) return;
          haptic('tap');
          closeOtherSheets('water-walk');
          ui.open('water-walk');
        }}
      >
        <span className="wt-head">
          <span className="wt-eyebrow">Today’s water walk</span>
          <span className="wt-more">
            Full day
            <Icon name="caret-right" size="sm" />
          </span>
        </span>
        <span className="wt-scene" id="wt-scene" ref={scene}></span>
        <span className="wt-status">
          <i className="wt-dot" id="wt-dot" style={l ? { background: l.c } : undefined}></i>
          <b className="wt-stt" id="wt-stt">
            {lt}
          </b>
        </span>
        <span className="wt-sub" id="wt-sub">
          {l ? l.sub : ''}
        </span>
      </button>
      <span className="wt-sr" id="wt-sr" role="status" aria-live="polite">
        {sr}
      </span>
    </section>
  );
}

/** The full-day sheet (old #wt-modal). */
export function WalkSheet({ P }: { P: Wp2PlanOn | null }) {
  useStore();
  const { open } = useSheet('water-walk');
  const opener = useRef<Element | null>(null);
  const once = useOnce();
  const M = open && P ? model(store.data, store.settings, P, nowMinOf(new Date()), getTodayKey()) : null;
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const sh = document.querySelector<HTMLElement>('#wt-modal .sheet');
    if (sh) {
      const nx = sh.querySelector<HTMLElement>('.wt-r.next,.wt-r.due');
      sh.scrollTop = nx ? Math.max(0, nx.offsetTop - 160) : 0;
      sh.querySelector<HTMLElement>('.wt-x')?.focus({ preventScroll: true });
    }
    return () => {
      const o = opener.current as HTMLElement | null;
      if (o && o.focus) {
        try {
          o.focus({ preventScroll: true });
        } catch {
          /* ignore */
        }
      }
      opener.current = null;
    };
  }, [open]);
  const f = P ? sheetFoot(P) : null;
  const close = () => ui.close('water-walk');
  return (
    <Overlay name="water-walk" id="wt-modal" labelledBy="wt-sh-t" sheetClass="settings-sheet wt-sheet">
      <div id="wt-body">
        {P && M && f ? (
          <>
            <div className="wt-top">
              <h2 id="wt-sh-t">{SHEET_TITLE}</h2>
              <button type="button" className="wt-x" data-wt="close" aria-label="Close" onClick={close}>
                ✕
              </button>
            </div>
            <div className="wt-tot">
              <span>{f.total}</span>
              <span className={'wt-pill ' + M.k}>{PILL[M.k]}</span>
            </div>
            <div className="wt-why">{sheetWhy(P, M)}</div>
            <ul className="wt-list" aria-label="Your day">
              {sheetRows(P, M, store.settings).map((r, i) =>
                r.kind === 'mark' ? (
                  <li key={i} className="wt-r mark">
                    <span className="wt-t">{sheetRowTime(r)}</span>
                    <span className="wt-d">
                      <i></i>
                    </span>
                    <span className="wt-b">{r.label}</span>
                  </li>
                ) : (
                  <li key={i} className={'wt-r ' + r.kind}>
                    <span className="wt-t">{sheetRowTime(r)}</span>
                    <span className="wt-d">
                      <i></i>
                    </span>
                    <span className="wt-b">
                      <span>
                        <strong>{r.ml} ml</strong>
                        <small>{r.sub || ''}</small>
                      </span>
                      {r.log ? (
                        <button
                          type="button"
                          className="wt-log"
                          data-wt="log"
                          data-ml={r.log}
                          aria-label={'Log ' + r.log + ' millilitres'}
                          onClick={() => {
                            if ((r.log as number) > 0 && once()) addQuickWater(r.log as number);
                          }}
                        >
                          Log
                        </button>
                      ) : null}
                    </span>
                  </li>
                ),
              )}
            </ul>
            <div className="wt-foot">
              <div>
                <b>{f.total}</b>
                <small>{f.left}</small>
              </div>
              <button
                type="button"
                className="wt-foot-btn"
                data-wt="log"
                data-ml={f.ml ?? undefined}
                disabled={f.ml === null}
                onClick={() => {
                  if (f.ml && f.ml > 0 && once()) addQuickWater(f.ml);
                }}
              >
                {f.button}
              </button>
            </div>
          </>
        ) : null}
      </div>
    </Overlay>
  );
}
