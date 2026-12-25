// The Water page of the living worlds: a moving water scene with today's real water, then the plan, the bottle, the
// water walk, the timeline and body signals further down in the same place. The parts below the scene are the
// app's own water components (src/features/water), so every rule, id and live number is the same as before.
import { lazy, Suspense, useEffect, useRef, type ComponentType } from 'react';
import { ui, useUi } from '../../../app/ui';
import { useStore } from '../../../app/useStore';
import { Button, haptic } from '../../../components/kit';
import { bottleLive } from '../../../lib/home/inputs';
import type { WorldId } from '../../../lib/settings/look';
import { store } from '../../../lib/storage/store';
import { clock12 } from '../../../lib/water/bottlePace';
import { bottleDrives } from '../../../lib/water/bottleSteps';
import { URINE_LEVELS, urineNow } from '../../../lib/water/urine';
import '../../water';
import { closeOtherSheets } from '../../water/actions';
import { v2Plan, waterNow } from '../../water/model';
import { useTick } from '../../water/state';
import { BottlePace, BottleStrip, WpCard } from '../../water/Tank';
import { UrineQuick } from '../../water/UrineQuick';
import { WalkCard } from '../../water/WaterWalk';
import { Wp2Plan } from '../../water/Wp2Plan';
import { WpTimeline } from '../../water/WpViews';
import { useWorld } from '../model';
import { Hero } from './Hero';
import './water.css';

/** Moving pieces of the world between the cards. Fixed height, so nothing moves when the pictures arrive. */
const DRIFT: Record<WorldId, ComponentType<{ n: 1 | 2 }>> = {
  forest: lazy(() => import('./scenes/forest').then((x) => ({ default: x.Drift }))),
  volcano: lazy(() => import('./scenes/volcano').then((x) => ({ default: x.Drift }))),
  himalaya: lazy(() => import('./scenes/himalaya').then((x) => ({ default: x.Drift }))),
  ocean: lazy(() => import('./scenes/ocean').then((x) => ({ default: x.Drift }))),
  monsoon: lazy(() => import('./scenes/monsoon').then((x) => ({ default: x.Drift }))),
};
function Between({ world, n }: { world: WorldId; n: 1 | 2 }) {
  const D = DRIFT[world];
  return (
    <div className={'ww-drift ww-drift' + n} data-zone={'drift' + n} aria-hidden="true">
      <Suspense fallback={null}>
        <D key={world} n={n} />
      </Suspense>
    </div>
  );
}

/** Body signals: the quick bathroom slider (it moves the plan at once) and the way to the full sheet. */
function Signals({ now }: { now: Date }) {
  const last = urineNow(store.data, now.getTime()).last;
  return (
    <section className="ds-card ww-signals" id="ww-signals" aria-label="Body signals">
      <h2 className="ds-h3">Body signals</h2>
      <p className="ww-signals-last">
        {last
          ? 'Last visit: ' + URINE_LEVELS[last.v].toLowerCase() + ' at ' + clock12(last.at)
          : 'Your plan moves with the colour you log.'}
      </p>
      <UrineQuick id="ww-urine" />
      <Button
        variant="secondary"
        block
        id="ww-signal"
        onClick={() => {
          haptic('tap');
          closeOtherSheets('signal');
          ui.open('signal');
        }}
      >
        Track signal
      </Button>
    </section>
  );
}

/** Scenery stops when nobody sees it: off screen, or the app in the background. */
function usePause(ref: { current: HTMLElement | null }) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const vis = () => el.classList.toggle('wd-hidden', document.hidden);
    vis();
    document.addEventListener('visibilitychange', vis);
    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('wd-off', !e.isIntersecting)), {
        rootMargin: '120px 0px',
      });
      el.querySelectorAll('[data-zone]').forEach((n) => io!.observe(n));
    }
    return () => {
      document.removeEventListener('visibilitychange', vis);
      io?.disconnect();
    };
  }, [ref]);
}

export default function WaterWorld() {
  useStore();
  useUi();
  useTick(30000);
  const { m, a } = useWorld();
  const root = useRef<HTMLElement>(null);
  usePause(root);
  const w = waterNow(new Date());
  const P = v2Plan(w.now);
  // an open bottle drives the next step: the plan's own "next" and the timeline wait meanwhile
  const L = bottleLive(store.data, store.settings, store.waterTarget, w.now);
  const bottle = bottleDrives(L && L.b);
  const plan = <Wp2Plan key="plan" P={P} bottle={bottle && L && L.b ? L.b : null} />;
  const card = <WpCard key="card" w={w} />;
  const holder = (
    <div className="ww-group" key="bottle">
      <BottleStrip w={w} />
      <BottlePace w={w} />
    </div>
  );
  return (
    <main ref={root} id="world-water" className={'wd-water ww-' + m.world} data-part={m.part}>
      <Hero m={m} a={a} w={w} />
      <div className="wr ww-body" id="wr">
        {bottle ? [holder, plan, card] : [plan, card, holder]}
        <Between world={m.world} n={1} />
        <WalkCard w={w} P={P} />
        {!bottle && <WpTimeline w={w} />}
        <Signals now={w.now} />
        <Between world={m.world} n={2} />
      </div>
    </main>
  );
}
