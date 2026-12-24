// The top of the Water page: one moving water scene of the chosen world with today's real water in it. The numbers,
// the add buttons (hold = change), pour (hold the scene, drag up), undo and the pal that talks are the same in every
// world; the scenery comes from scenes/<world>.tsx in its own file, so only one world's pictures load.
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import { ui } from '../../../app/ui';
import { haptic, Icon } from '../../../components/kit';
import { CRAB_BUBBLE_MS, CRAB_TAP_BUZZ, crabLine, crabMood } from '../../../lib/forest/crab';
import type { WorldId } from '../../../lib/settings/look';
import { store } from '../../../lib/storage/store';
import { dayEntries, waterEntries } from '../../../lib/water/amount';
import { quickButtons, quickLabel } from '../../../lib/water/quick';
import { pourBuzz, pourCommits, pourMl, pourTip } from '../../../lib/water/tank';
import { nowMinOf } from '../../../lib/waterPlan/v1/util';
import { addQuickWater, closeOtherSheets } from '../../water/actions';
import { buzz, pour } from '../../water/fx';
import { useHold } from '../../water/hold';
import { startTilt } from '../../water/liveWater';
import { crabPlanOf, v1Today, type WaterNow } from '../../water/model';
import { useWaterState } from '../../water/state';
import { Ghost, Since } from '../../water/Tank';
import { share } from '../model';
import { animateAll, DESIGN_W, gust, MAX_W, useCount, useEvery } from '../stage';
import type { WorldActions, WorldModel } from '../types';
import type { SceneProps } from './types';

/** Design px of the scene at 390 px wide: fixed, so nothing moves while the pictures load. */
export const HERO_H = 760;

const SCENES: Record<WorldId, ComponentType<SceneProps>> = {
  forest: lazy(() => import('./scenes/forest')),
  volcano: lazy(() => import('./scenes/volcano')),
  himalaya: lazy(() => import('./scenes/himalaya')),
  ocean: lazy(() => import('./scenes/ocean')),
  monsoon: lazy(() => import('./scenes/monsoon')),
};
/** Who talks in each world (it moves with your water). */
const PAL: Record<WorldId, string> = {
  forest: 'Crab',
  volcano: 'Hot steel',
  himalaya: 'Kite',
  ocean: 'Submarine',
  monsoon: 'Paper boat',
};
const HINT: Record<WorldId, string> = {
  forest: 'Drop a stone and the sea climbs the beach',
  volcano: 'Turn a valve to cool the steel',
  himalaya: 'Give the kite more string',
  ocean: 'Every ml takes you a little deeper',
  monsoon: 'Tap a cloud and it rains into the dam',
};
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

function Pal({ w, world }: { w: WaterNow; world: WorldId }) {
  const st = useWaterState();
  const [say, setSay] = useState<{ text: string; n: number } | null>(null);
  const plan = crabPlanOf(v1Today(w.now));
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
  const line = crabLine(mood, w.todayTotal, w.target, plan)
    .replace('I am drying out... ', 'It is getting dry. ')
    .replace('a glass with me?', 'A glass now?');
  useEffect(() => {
    if (!say) return;
    const id = setTimeout(() => setSay(null), CRAB_BUBBLE_MS);
    return () => clearTimeout(id);
  }, [say]);
  return (
    <div className={'ww-pal m-' + mood}>
      <button
        type="button"
        id="pal"
        aria-label={PAL[world] + ': ' + line}
        onClick={(e) => {
          setSay((s) => ({ text: line, n: (s ? s.n : 0) + 1 }));
          buzz(CRAB_TAP_BUZZ);
          e.currentTarget.animate?.([{ scale: '1' }, { scale: '1.12 .92' }, { scale: '.96 1.06' }, { scale: '1' }], {
            duration: 520,
            easing: 'ease-out',
          });
        }}
      >
        <span className="ww-pal-art" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </button>
      {say && (
        <span className="ww-say" id="pal-say" key={say.n} role="status">
          {say.text}
        </span>
      )}
    </div>
  );
}

/** One add button: tap adds, holding it opens "Change this button". */
function Add({ i, ml, onAdd }: { i: number; ml: number; onAdd: (i: number) => void }) {
  const hold = useHold(() => {
    closeOtherSheets();
    ui.open('water-quick', i);
    buzz(15);
  });
  return (
    <button
      type="button"
      className={'ww-add ww-add' + i + (ml > 999 ? ' long' : '')}
      data-add={ml}
      data-ml={ml}
      aria-label={quickLabel(ml)}
      {...hold.props}
      onClick={(e) => {
        if (hold.took()) return;
        haptic('tap');
        pour(e.currentTarget);
        onAdd(i);
        addQuickWater(ml);
      }}
    >
      <span className="ww-add-art" aria-hidden="true" />
      <span className="ww-add-n">{'+' + ml}</span>
    </button>
  );
}

interface Pouring {
  x: number;
  y: number;
  h: number;
  t: ReturnType<typeof setTimeout>;
  on: boolean;
  ml: number;
}

export function Hero({ m, a, w }: { m: WorldModel; a: WorldActions; w: WaterNow }) {
  const outer = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [z, setZ] = useState(() => Math.min(MAX_W, window.innerWidth || DESIGN_W) / DESIGN_W);
  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const fit = () => {
      const width = Math.min(MAX_W, el.clientWidth);
      if (width > 0) setZ(Math.round((width / DESIGN_W) * 1000) / 1000);
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => (stage.current ? startTilt(stage.current) : undefined), []);
  useEvery(15000, () => gust(stage.current));

  // ---- pour: hold the scene, drag up, let go ----
  const P = useRef<Pouring | null>(null);
  // how much is being poured right now (null = not pouring), and where the finger is
  const [pouring, setPouring] = useState<{ ml: number; x: number; y: number } | null>(null);
  useEffect(() => {
    const el = outer.current;
    if (!el) return;
    const still = (e: TouchEvent) => {
      if (P.current?.on) e.preventDefault();
    };
    el.addEventListener('touchmove', still, { passive: false });
    return () => {
      el.removeEventListener('touchmove', still);
      if (P.current) clearTimeout(P.current.t);
      P.current = null;
    };
  }, []);
  const down = (e: PointerEvent<HTMLElement>) => {
    if (P.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if ((e.target as Element).closest('button')) return;
    const r = e.currentTarget.getBoundingClientRect();
    const at = { x: e.clientX - r.left, y: e.clientY - r.top };
    const p: Pouring = {
      x: e.clientX,
      y: e.clientY,
      // 1000 ml is about half a screen of dragging, as on the previous water card
      h: Math.min(r.height, 420),
      on: false,
      ml: 0,
      t: setTimeout(() => {
        if (P.current !== p) return;
        p.on = true;
        buzz(12);
        setPouring({ ml: 0, ...at });
      }, 300),
    };
    P.current = p;
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const p = P.current;
    if (!p) return;
    if (!p.on) {
      if (Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) > 10) {
        clearTimeout(p.t);
        P.current = null;
      }
      return;
    }
    const ml = pourMl(p.y - e.clientY, p.h);
    if (pourBuzz(p.ml, ml)) buzz(4);
    p.ml = ml;
    const r = e.currentTarget.getBoundingClientRect();
    setPouring({ ml, x: e.clientX - r.left, y: e.clientY - r.top });
  };
  const up = (commit: boolean) => {
    const p = P.current;
    if (!p) return;
    P.current = null;
    clearTimeout(p.t);
    if (!p.on) {
      // a plain tap on the scenery: a breath of wind
      if (commit) gust(stage.current);
      return;
    }
    setPouring(null);
    if (commit && pourCommits(p.ml)) {
      if (outer.current) buzz(12);
      addQuickWater(p.ml);
    }
  };

  const total = w.total;
  const shown = useCount(total);
  const f = share(total + (pouring ? pouring.ml : 0), w.target);
  const reached = total >= w.target;
  const over = total - w.target;
  // whatever added the water (a tap, the widget, an alert), the scene answers
  const was = useRef(total);
  useEffect(() => {
    const up = total > was.current;
    was.current = total;
    if (!up) return;
    gust(stage.current);
    animateAll(stage.current, '.ww-kick', (n) =>
      n.animate([{ scale: '1' }, { scale: '1.6', offset: 0.35 }, { scale: '1' }], {
        duration: 1900,
        easing: 'ease-out',
      }),
    );
    animateAll(stage.current, '.ww-pal-art', (n) =>
      n.animate(
        [{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '9deg' }, { rotate: '-4deg' }, { rotate: '0deg' }],
        {
          duration: 1700,
          easing: 'ease-in-out',
        },
      ),
    );
  }, [total]);
  const onAdd = (i: number) => {
    animateAll(stage.current, '.ww-add' + i + ' .ww-add-art', (n) => {
      if (m.world === 'volcano')
        n.animate([{ rotate: '0deg' }, { rotate: '216deg' }], { duration: 1100, easing: 'cubic-bezier(.3,.8,.4,1)' });
      else
        n.animate([{ translate: '0 0' }, { translate: '0 9px', scale: '1.1 .88' }, { translate: '0 0' }], {
          duration: 520,
          easing: 'ease-out',
        });
    });
    animateAll(stage.current, '.ww-shower', (n) => {
      n.style.left = [8, 92, 184, 280][i] + 'px';
      n.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], 1900);
    });
  };

  const Scene = SCENES[m.world];
  return (
    <section
      ref={outer}
      id="tank"
      className={'ww-hero' + (reached ? ' done' : '') + (pouring ? ' pouring' : '')}
      aria-label="Water today"
      style={{ height: HERO_H * z }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={() => up(true)}
      onPointerCancel={() => up(false)}
      onPointerLeave={() => up(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        ref={stage}
        className="ww-stage"
        data-zone="water"
        data-part={m.part}
        data-weather={m.weather || undefined}
        data-reached={reached ? '1' : undefined}
        style={{ zoom: z, '--f': f } as CSSProperties}
      >
        <Suspense fallback={null}>
          <Scene key={m.world} m={m} f={f} reached={reached} />
        </Suspense>
        <Pal w={w} world={m.world} />
        <h1 className="ww-lab">Water today</h1>
        <div className="ww-main">
          <div className="ww-num">
            <span id="wd-ml">
              <span id="tank-ml">{fmt(shown)}</span>
            </span>
            <small>ml</small>
          </div>
          <p id="wd-left">
            <span id="tank-sub">
              {!reached
                ? fmt(w.target - total) + ' ml to go of ' + fmt(w.target)
                : over > 0
                  ? 'Goal reached, ' + fmt(over) + ' ml over'
                  : 'Goal of ' + fmt(w.target) + ' ml reached'}
            </span>
          </p>
        </div>
        <div className="ww-more">
          <Since past={false} todayKey={w.todayKey} />
          <Ghost w={w} />
        </div>
        <button
          type="button"
          id="wd-undo"
          className="ww-undo"
          disabled={!m.water.canUndo}
          aria-label="Undo the last water"
          onClick={() => a.undoWater()}
        >
          <Icon name="undo" />
          Undo
        </button>
        <div id="tank-quick" className="ww-adds">
          {quickButtons(store.settings).map((ml, i) => (
            <Add key={i} i={i} ml={ml} onAdd={onAdd} />
          ))}
        </div>
        <p className="ww-hint">{HINT[m.world]}</p>
      </div>
      {pouring && (
        <div
          className="ww-tip"
          role="status"
          style={{
            left: Math.max(8, Math.min((outer.current?.clientWidth || DESIGN_W) - 168, pouring.x - 80)),
            top: Math.max(8, pouring.y - 84),
          }}
        >
          {pourTip(pouring.ml)}
        </div>
      )}
    </section>
  );
}
