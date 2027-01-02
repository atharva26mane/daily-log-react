// The water tank (hero) of the Water view: fill, live water, crab pal, number, since-last-water,
// ghost race, water plan card (v1), quick buttons (tap / hold to change), pour to log, bottle strip and pace.
// Ports old index.html markup ~1868-1902, renderMain tank part (~4950-4966), __fx.tank (~3149),
// quick buttons + pour (~9943-10027), updateSince (~5294-5318), crab pal + ghost (~9789-9868),
// v1 card (~9342-9381), bottle strip (~8150-8172) and bottle pace (~12818-12863).
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { nativeAlertsOn, schedSoon } from '../../app/native';
import { setPref } from '../../app/actions';
import { isNative } from '../../lib/native/platform';
import { alertsFromHere } from '../../lib/reminders/health';
import { subscribedHere } from '../../lib/reminders/push';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { ui } from '../../app/ui';
import { Button, cx, Icon, haptic } from '../../components/kit';
import { store } from '../../lib/storage/store';
import { dayEntries, waterEntries } from '../../lib/water/amount';
import { pourBuzz, pourCommits, pourDrop, pourMl, pourTip, sinceText, tankView } from '../../lib/water/tank';
import { QUICK_LONG_PRESS_MS, QUICK_MOVE_CANCEL_PX, quickButtons, quickLabel } from '../../lib/water/quick';
import { bottleStrip } from '../../lib/water/bottle';
import { clock12, ensureBy, PACE_BY, paceOpen, paceSetBy } from '../../lib/water/bottlePace';
import { CRAB_BUBBLE_MS, CRAB_TAP_BUZZ, crabAria, crabClass, crabLine, crabMood } from '../../lib/forest/crab';
import { bestDay, ghostView } from '../../lib/forest/ghost';
import { cardModel } from '../../lib/waterPlan/v1/views';
import { nowMinOf } from '../../lib/waterPlan/v1/util';
import {
  addQuickWater,
  bottleStart,
  bottleStepDrank,
  bottleUndo,
  closeOtherSheets,
  logWater,
  patchSettings,
} from './actions';
import { useHold } from './hold';
import { useOnce } from './once';
import { bottleStepLabel, bottleStepSub, bottleStepText } from '../../lib/water/bottleSteps';
import { bottleLive, bottleRate } from '../../lib/home/inputs';
import { buzz, calm, countUp, glimmer, pour, splashTap } from './fx';
import { BigBottle, BottleIcon, PalCrab, TankWaves } from './icons';
import { startLiveWater, startTilt } from './liveWater';
import { crabPlanOf, mlOf, v1Today, type WaterNow } from './model';
import { useTick, useWaterState, waterState } from './state';

/** "Since last water 00:12:03", redrawn every second (old tickClock -> updateSince). */
export function Since({ past, todayKey }: { past: boolean; todayKey: string }) {
  useTick(1000);
  const t = sinceText(dayEntries(store.data, todayKey), todayKey, new Date(), past);
  return (
    <div className="tank-since" id="tank-since" style={{ display: t === null ? 'none' : 'block' }}>
      {t ?? ''}
    </div>
  );
}

/** The crab pal on the tank and its speech bubble. */
function Pal({ w }: { w: WaterNow }) {
  const st = useWaterState();
  const btn = useRef<HTMLButtonElement>(null);
  const [say, setSay] = useState<{ text: string; n: number } | null>(null);
  const T = v1Today(w.now);
  const plan = crabPlanOf(T);
  const pr = store.settings.profile || {};
  const mood = crabMood({
    nowMs: w.now.getTime(),
    nowMin: Math.floor(nowMinOf(w.now)),
    total: w.todayTotal,
    goal: w.target,
    wake: pr.wake,
    bed: pr.bed,
    waters: waterEntries(dayEntries(store.data, w.todayKey)),
    plan,
    celebUntil: st.celebUntil,
    happyUntil: st.happyUntil,
  });
  const line = crabLine(mood, w.todayTotal, w.target, plan);
  const cls = crabClass(mood);
  // a celebration with reduced motion shows the happy face without the hop (old __forest.celebrate)
  const palCls = calm && st.celebUntil > w.now.getTime() ? cls.cls.replace(' bounce', '') : cls.cls;
  useEffect(() => {
    const c = document.getElementById('crab');
    if (c) c.classList.toggle('slow', cls.slow);
  }, [cls.slow]);
  useEffect(() => {
    if (!say) return;
    const id = setTimeout(() => setSay(null), CRAB_BUBBLE_MS);
    return () => clearTimeout(id);
  }, [say]);
  const tap = () => {
    setSay((s) => ({ text: line, n: (s ? s.n : 0) + 1 }));
    const el = btn.current;
    if (el) {
      el.classList.remove('bounce');
      void el.offsetWidth;
      el.classList.add('bounce');
    }
    buzz(CRAB_TAP_BUZZ);
  };
  return (
    <>
      <button
        ref={btn}
        className={palCls}
        id="pal"
        type="button"
        aria-label={crabAria(line)}
        hidden={w.past}
        onClick={(e) => {
          e.stopPropagation();
          tap();
        }}
      >
        <PalCrab />
      </button>
      <span className={'pal-say' + (say ? ' in' : '')} id="pal-say" key={say ? say.n : 0} hidden={!say}>
        {say ? say.text : ''}
      </span>
    </>
  );
}

/** Ghost race line ("Ahead of best you by 200 ml"). */
export function Ghost({ w }: { w: WaterNow }) {
  const g = w.past
    ? null
    : ghostView(
        bestDay(store.data, w.todayKey, w.target, mlOf),
        Math.floor(nowMinOf(w.now)),
        w.todayTotal,
        w.target,
        w.past,
      );
  return (
    <div className="tank-ghost" id="tank-ghost" hidden={!g} title={g ? g.who : undefined}>
      {g ? g.text : ''}
    </div>
  );
}

/** The water plan row (v1 card): a list-row card under the hero. Not set up: "Set up". Set up: its status and "Drank it". */
export function WpCard({ w }: { w: WaterNow }) {
  const once = useOnce();
  const T = v1Today(w.now);
  const m = cardModel(T);
  const text = m.title + m.sub + (m.log ? 'Drank it' : m.setup ? 'Set up' : '');
  const open = (v?: string) => {
    haptic('tap');
    closeOtherSheets('water-plan');
    ui.open('water-plan', v || (T ? 'plan' : 'setup'));
  };
  return (
    <div
      className="ds-row-card wr-row"
      id="wp-card"
      role="button"
      tabIndex={0}
      hidden={w.past}
      aria-label={T ? 'Water plan. ' + text : 'Make a water plan'}
      onClick={(e) => {
        const b = (e.target as Element).closest<HTMLElement>('[data-wp]');
        if (b && b.dataset.wp === 'log') {
          e.stopPropagation();
          if (!once()) return;
          logWater(+(b.dataset.ml || 0), b);
          splashTap();
          return;
        }
        open(b && b.dataset.wp === 'setup' ? 'setup' : undefined);
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault();
          open();
        }
      }}
    >
      <span className={cx('ds-badge-ic', m.live && 'wr-live')}>
        <Icon name="drop" />
      </span>
      <span className="ds-row-main">
        <span className="ds-row-title">{m.title}</span>
        <span className="ds-row-sub">{m.sub}</span>
      </span>
      {m.setup ? (
        <Button variant="secondary" data-wp="setup" haptic="tap">
          Set up
        </Button>
      ) : m.log ? (
        <Button variant="secondary" data-wp="log" data-ml={m.log.ml}>
          Drank it
        </Button>
      ) : (
        <span className="ds-row-end">
          <Icon name="caret-right" size="sm" />
        </span>
      )}
    </div>
  );
}

/** The four quick buttons: tap adds water, hold 550 ms opens "Change this button". */
function Quick({ past }: { past: boolean }) {
  const q = quickButtons(store.settings);
  const lp = useRef<{
    t: ReturnType<typeof setTimeout> | undefined;
    fired: boolean;
    x: number;
    y: number;
    on: boolean;
  }>({
    t: undefined,
    fired: false,
    x: 0,
    y: 0,
    on: false,
  });
  const clear = () => {
    clearTimeout(lp.current.t);
    lp.current.on = false;
  };
  useEffect(() => () => clearTimeout(lp.current.t), []);
  return (
    <div
      className="tank-quick"
      id="tank-quick"
      style={{ display: past ? 'none' : 'flex' }}
      onPointerUp={clear}
      onPointerCancel={clear}
      onPointerLeave={clear}
      onContextMenu={(e) => e.preventDefault()}
      onClickCapture={(e) => {
        if (lp.current.fired) {
          e.stopPropagation();
          e.preventDefault();
          lp.current.fired = false;
        }
      }}
    >
      {q.map((ml, i) => (
        <button
          key={i}
          className="quick-btn ds-chip ds-chip--amount"
          data-ml={ml}
          aria-label={quickLabel(ml)}
          onPointerDown={(e) => {
            lp.current.fired = false;
            clearTimeout(lp.current.t);
            lp.current.x = e.clientX;
            lp.current.y = e.clientY;
            lp.current.on = true;
            lp.current.t = setTimeout(() => {
              lp.current.fired = true;
              closeOtherSheets();
              ui.open('water-quick', i);
              buzz(15);
            }, QUICK_LONG_PRESS_MS);
          }}
          onPointerMove={(e) => {
            if (!lp.current.on) return;
            if (Math.abs(e.clientX - lp.current.x) + Math.abs(e.clientY - lp.current.y) > QUICK_MOVE_CANCEL_PX) clear();
          }}
          onClick={(e) => {
            haptic('tap');
            pour(e.currentTarget);
            addQuickWater(ml);
            splashTap();
          }}
        >
          {'+' + ml}
        </button>
      ))}
    </div>
  );
}

/** The bottle row (old #tank-bottle): a list-row card under the plan. Not set up: "Set up". Set up: its status. */
export function BottleStrip({ w }: { w: WaterNow }) {
  const s = bottleStrip(store.settings, w.now.getTime(), w.todayKey, w.past);
  const finish = () => ui.open('bottle', { mode: 'finish' });
  const act = (k: string) => {
    if (k === 'setup') ui.open('bottle', { mode: 'size', after: true });
    else if (k === 'size') ui.open('bottle', { mode: 'size', after: false });
    else if (k === 'start') bottleStart();
    else if (k === 'finish' || k === 'edit') finish();
    else if (k === 'undo') bottleUndo();
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
      e.preventDefault();
      finish();
    }
  };
  return (
    <div
      className="wr-bottle"
      id="tank-bottle"
      onClick={(e) => {
        const a = (e.target as Element).closest<HTMLElement>('[data-bt]');
        if (a) act(a.dataset.bt || '');
      }}
    >
      {s.kind !== 'hidden' && s.undo ? (
        <p className="wr-undo">
          Logged <b>{s.undo.ml} ml</b> in {s.undo.n}
          {s.undo.n === 1 ? ' part' : ' parts'}.{' '}
          <Button variant="ghost" data-bt="undo">
            Undo
          </Button>
        </p>
      ) : null}
      {s.kind === 'hidden' ? null : (
        <div
          className="ds-row-card wr-row"
          {...(s.kind === 'open' ? { 'data-bt': 'edit', role: 'button', tabIndex: 0, onKeyDown: onKey } : {})}
        >
          <span className={cx('ds-badge-ic', s.kind === 'open' && 'wr-live')}>
            <BottleIcon />
          </span>
          <span className="ds-row-main">
            <span className="ds-row-title">{s.title}</span>
            <span className="ds-row-sub">{s.sub}</span>
          </span>
          <Button variant="secondary" data-bt={s.kind === 'open' ? 'finish' : s.kind}>
            {s.button}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Bottle plan card under the strip (old #bt-pace). Shows the same next step as Home and the Next sip widget:
 * "Drink to mark 2 by 11:30 am", or catch-up steps when you are behind. "Drank it" logs that water now.
 */
/** In the app, when this phone sends no alerts at all: the open bottle says so, with the way to turn them on. */
function BottleAlertsOff() {
  if (!isNative()) return null;
  const off = !subscribedHere(lsGet(KEYS.push));
  if (!off && alertsFromHere(lsGet(KEYS.alertsFrom))) return null;
  const on = () => {
    setPref(KEYS.alertsFrom, 'here');
    if (off) void nativeAlertsOn();
    else schedSoon();
  };
  return (
    <div className="wr-pace-off" role="status">
      <p>
        {off
          ? 'Alerts are off on this phone, so your bottle cannot remind you.'
          : 'Another app sends your alerts, so this one stays silent.'}
      </p>
      <Button variant="secondary" onClick={on}>
        {off ? 'Turn on' : 'Use this app'}
      </Button>
    </div>
  );
}

export function BottlePace({ w }: { w: WaterNow }) {
  const once = useOnce();
  const hold = useHold(() => {
    const cur = bottleLive(store.data, store.settings, store.waterTarget, new Date());
    ui.open('bottle', { mode: 'step', ml: cur && cur.b && cur.b.next ? cur.b.next.ml : 100 });
  });
  const L = w.past ? null : bottleLive(store.data, store.settings, store.waterTarget, w.now);
  useEffect(() => {
    if (L && L.changed) patchSettings({ bottleOpen: L.o });
  });
  if (!L || !L.b) return <div id="bt-pace" />;
  const o = L.o;
  const b = L.b;
  const nowMs = w.now.getTime();
  const rate = () => bottleRate(store.data, store.settings, store.waterTarget, new Date());
  const tick = (ev: MouseEvent<HTMLButtonElement>) => {
    const btn = ev.currentTarget;
    if (hold.took()) return;
    if (!once() || !bottleStepDrank()) return;
    const rr = btn.getBoundingClientRect();
    glimmer(rr.left + rr.width / 2, rr.top + rr.height / 2, { n: 10, spread: 40 });
  };
  const setBy = (v: 'auto' | number) => {
    const cur = paceOpen(store.settings.bottleOpen, Date.now());
    if (!cur) return;
    const e = ensureBy(cur, cur.by && cur.by > cur.start ? 0 : rate()).o;
    patchSettings({ bottleOpen: paceSetBy(e, v, rate(), Date.now()) });
    schedSoon();
  };
  const span = Math.round(((o.by as number) - o.start) / 60000);
  const pick = o.byAuto ? 'auto' : String(span);
  const n = b.next;
  const dots = b.marks.map((m) => (m.reached ? 'on' : m.at <= nowMs + 60000 ? 'due' : ''));
  return (
    <div id="bt-pace" className="wr-pace-wrap">
      <section className="ds-card wr-pace" role="region" aria-label="Bottle plan">
        <BottleAlertsOff />
        <div className="wr-pace-top">
          <div className="wr-pace-bottle">
            <BigBottle frac={b.left / b.size} size={b.size} />
          </div>
          <div className="wr-pace-side">
            <p className="wr-pace-left">
              <b>{b.left}</b> ml left
              <small> of {b.size} ml</small>
            </p>
            {!n ? (
              <div className="wr-pace-main">
                <p className="wr-pace-lab">Bottle plan</p>
                <p className="wr-pace-now">{b.short ? 'No more sips before bed' : 'All sips done'}</p>
                <p className="wr-pace-sub">
                  {b.short ? `${b.short} ml can stay in the bottle. ` : null}
                  Tap <b>Finish</b> above to close the bottle.
                </p>
              </div>
            ) : (
              <>
                <div className="wr-pace-main">
                  <p className="wr-pace-lab">{bottleStepLabel(b)}</p>
                  <p className="wr-pace-now">{bottleStepText(n, nowMs)}</p>
                  <p className="wr-pace-sub">
                    {b.catchUp || b.short ? (
                      bottleStepSub(b, n)
                    ) : (
                      <>
                        {n.ml} ml · finish by <b>{clock12(b.end)}</b> · {b.left} ml left
                      </>
                    )}
                  </p>
                  {b.catchUp && L.why ? <p className="wr-pace-why">{L.why}</p> : null}
                </div>
                <Button
                  variant="secondary"
                  className={cx('wr-pace-go', b.due && 'due')}
                  data-bp="tick"
                  aria-label={'Drank it: ' + n.ml + ' ml'}
                  onClick={tick}
                  {...hold.props}
                >
                  Drank it
                </Button>
              </>
            )}
          </div>
        </div>
        <div className="wr-pace-dots" aria-hidden="true">
          {dots.map((d, i) => (
            <i key={i} className={d} />
          ))}
        </div>
        {n ? (
          <div className="ds-chips wr-pace-by" role="radiogroup" aria-label="Finish the bottle in">
            <span className="ds-caption">Finish in</span>
            {PACE_BY.map((x) => (
              <button
                key={String(x[0])}
                type="button"
                role="radio"
                data-bp-by={x[0]}
                className="ds-chip"
                aria-checked={pick === String(x[0])}
                aria-pressed={pick === String(x[0])}
                onClick={() => {
                  haptic('tap');
                  setBy(x[0]);
                }}
              >
                {x[1]}
              </button>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}

interface PourState {
  x: number;
  y: number;
  y0: number;
  on: boolean;
  ml: number;
  h: number;
  base: number;
  t: ReturnType<typeof setTimeout> | undefined;
  tip: HTMLDivElement | null;
}

export function Tank({ w }: { w: WaterNow }) {
  const view = tankView(w.total, w.target);
  const tankRef = useRef<HTMLElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<HTMLCanvasElement>(null);
  const numRef = useRef<HTMLSpanElement>(null);
  const P = useRef<PourState | null>(null);
  const [pouring, setPouring] = useState(false);
  const [sim, setSim] = useState(false);

  // the ml number counts up (old __fx.tank)
  useLayoutEffect(() => {
    const el = numRef.current;
    if (!el) return;
    if (w.past) {
      el.textContent = String(w.total);
      return;
    }
    countUp(el, waterState.shown == null ? 0 : waterState.shown, w.total);
    waterState.shown = w.total;
  }, [w.total, w.past]);

  // the fill height (two frames later, so the CSS transition runs)
  const applyDrop = useRef<() => void>(() => {});
  applyDrop.current = () => fillRef.current?.style.setProperty('--drop', view.drop + '%');
  useEffect(() => {
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => applyDrop.current());
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [view.drop]);

  // live water + tilt
  useEffect(() => {
    const tk = tankRef.current;
    const cv = simRef.current;
    const f = fillRef.current;
    if (!tk || !cv || !f) return;
    const stopTilt = startTilt(f);
    const stopSim = startLiveWater(tk, cv);
    if (!calm && typeof cv.getContext === 'function') setSim(true);
    return () => {
      stopTilt();
      stopSim();
    };
  }, []);

  // while pouring, the page must not scroll
  useEffect(() => {
    const tk = tankRef.current;
    if (!tk) return;
    const tm = (e: TouchEvent) => {
      if (P.current && P.current.on) e.preventDefault();
    };
    tk.addEventListener('touchmove', tm, { passive: false });
    return () => tk.removeEventListener('touchmove', tm);
  }, []);

  const pourEnd = (commit: boolean) => {
    const p = P.current;
    if (!p) return;
    P.current = null;
    clearTimeout(p.t);
    if (p.on) {
      setPouring(false);
      if (p.tip) p.tip.remove();
      if (commit && pourCommits(p.ml)) {
        if (tankRef.current) pour(tankRef.current);
        addQuickWater(p.ml);
      } else applyDrop.current();
    }
  };
  const onDown = (e: PointerEvent<HTMLElement>) => {
    if (w.past || P.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as Element).closest('button, a, input, .wp-card, .wp-tl, .tank-bottle, .tank-quick')) return;
    const tank = e.currentTarget;
    const r = tank.getBoundingClientRect();
    const p: PourState = {
      x: e.clientX,
      y: e.clientY,
      y0: e.clientY,
      on: false,
      ml: 0,
      h: r.height,
      base: w.todayTotal,
      t: undefined,
      tip: null,
    };
    p.t = setTimeout(() => {
      if (P.current !== p) return;
      p.on = true;
      setPouring(true);
      buzz(12);
      const tip = document.createElement('div');
      tip.className = 'pour-tip';
      tip.textContent = pourTip(0);
      tank.appendChild(tip);
      p.tip = tip;
      tip.style.top = Math.max(8, p.y - r.top - 70) + 'px';
      tip.style.left = Math.max(8, Math.min(r.width - 150, p.x - r.left - 70)) + 'px';
    }, 300);
    P.current = p;
  };
  const onMove = (e: PointerEvent<HTMLElement>) => {
    const p = P.current;
    if (!p) return;
    if (!p.on) {
      if (Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) > 10) {
        clearTimeout(p.t);
        P.current = null;
      }
      return;
    }
    const ml = pourMl(p.y0 - e.clientY, p.h);
    if (pourBuzz(p.ml, ml)) buzz(4);
    p.ml = ml;
    const r = e.currentTarget.getBoundingClientRect();
    if (p.tip) {
      p.tip.textContent = pourTip(ml);
      p.tip.style.top = Math.max(8, e.clientY - r.top - 70) + 'px';
    }
    fillRef.current?.style.setProperty('--drop', pourDrop(p.base, ml, w.target) + '%');
  };

  return (
    <section
      ref={tankRef}
      className={'tank hx-water-only' + (view.done ? ' done' : '') + (sim ? ' sim' : '') + (pouring ? ' pouring' : '')}
      id="tank"
      aria-label={w.past ? 'Water that day' : 'Water today'}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={() => pourEnd(true)}
      onPointerCancel={() => pourEnd(false)}
      onContextMenu={(e) => {
        if (P.current) e.preventDefault();
      }}
    >
      <div className="tank-fill" id="tank-fill" aria-hidden="true" ref={fillRef}>
        <TankWaves />
        <div className="fill-body"></div>
      </div>
      <canvas id="tank-sim" aria-hidden="true" ref={simRef}></canvas>
      <Pal w={w} />
      <p className="wr-lab">{w.past ? 'Water that day' : 'Water today'}</p>
      <div className="tank-num">
        <span id="tank-ml" ref={numRef}></span>
        <small>ml</small>
      </div>
      <div className="tank-sub" id="tank-sub">
        {view.sub}
      </div>
      <Since past={w.past} todayKey={w.todayKey} />
      <Ghost w={w} />
      <Quick past={w.past} />
    </section>
  );
}
