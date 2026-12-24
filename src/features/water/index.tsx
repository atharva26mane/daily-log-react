// Water: the Water view of the today page (tank, quick buttons, bottle, plan cards, water walk, nudge) and
// all water sheets. WaterView is rendered by the today page as direct children of `.ground .container`
// (old #main-screen markup ~1865-1904 and the cards the old blocks inserted after #tank); WaterLayer is
// mounted once by the app and holds the sheets, the pull-down day panel and the watchers that ran on every
// old renderMain (goal celebration ~3149-3166, plop ~10254-10260, crab pal ~9836-9841, wp2-on ~11389).
import { useEffect } from 'react';
import { readLook } from '../../app/body';
import { useUi } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { showToast } from '../../components/kit';
import { happyAfterSip } from '../../lib/forest/crab';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { shouldPlop } from '../../lib/water/quick';
import { bottleLive } from '../../lib/home/inputs';
import { store } from '../../lib/storage/store';
import { bottleDrives } from '../../lib/water/bottleSteps';
import { shouldCelebrate } from '../../lib/water/tank';
import { isPast } from './actions';
import { DayPull } from './DayPull';
import { celebrate, plop } from './fx';
import { v2Plan, waterNow } from './model';
import { BottleSheet, QuickSheet, WaterSizesSheet } from './Sheets';
import { SignalSheet } from './SignalSheet';
import { useTick, waterState } from './state';
import { BottlePace, BottleStrip, Tank, WpCard } from './Tank';
import { WalkCard, WalkSheet } from './WaterWalk';
import './water.css';
import './worlds.css';
import { WaterPlanSheet } from './WaterPlanSheet';
import { Wp2Plan } from './Wp2Plan';
import { WpTimeline } from './WpViews';
import { setPref } from '../../app/actions';

export const POUR_TIP = 'New: hold the water card and drag up to pour. Hold a + button to change it.';
/** The living worlds have no water card: the whole scene pours. */
export const POUR_TIP_WORLDS = 'Hold the water and drag up to pour. Hold a + button to change it.';

export { addQuickWater, bottleFinish, bottleStart, logWater } from './actions';
export { crabCelebrate } from './state';
export { glimmer } from './fx';

/** The Water view (#tank, #wp-card, #tank-bottle, #wp2-plan, #wt-card, #wp-tl). The old "No water yet today" banner (#nudge) is gone. */
export function WaterView() {
  useStore();
  useUi();
  useTick(30000);
  const w = waterNow(new Date());
  const P = w.past ? null : v2Plan(w.now);
  // an open bottle drives the next step: the plan's own "next" and the timeline wait meanwhile
  const L = w.past ? null : bottleLive(store.data, store.settings, store.waterTarget, w.now);
  const bottle = bottleDrives(L && L.b);
  // one column of cards, top to bottom: the hero, the walk, the plan (card, or a row to set it up), the bottle, the timeline
  return (
    <div className="wr hx-water-only" id="wr">
      <Tank w={w} />
      <WalkCard w={w} P={P} />
      <Wp2Plan P={P} bottle={bottle && L && L.b ? L.b : null} />
      <WpCard w={w} />
      <BottleStrip w={w} />
      <BottlePace w={w} />
      {!bottle && <WpTimeline w={w} />}
    </div>
  );
}

// what the old renderMain hooks remembered between redraws
let lastDone: boolean | null = null;
let lastTot: number | null = null;

/** Runs after every data / settings / day change, like the old renderMain wrappers. */
function useWatchers() {
  useEffect(() => {
    const now = new Date();
    const w = waterNow(now);
    const past = w.past;
    // goal celebration, once a day (old __fx.tank)
    if (!past) {
      const done = w.total >= w.target;
      if (shouldCelebrate(lastDone, done, past, lsGet(KEYS.goalFx) || '', w.key)) {
        setPref(KEYS.goalFx, w.key);
        setTimeout(celebrate, 350);
      }
      lastDone = done;
      waterState.shown = w.total;
    }
    // water sound (round 2 `all`)
    if (shouldPlop(lastTot, w.todayTotal, Date.now() - waterState.bootAt, past)) plop();
    lastTot = w.todayTotal;
    // crab pal: happy for 5 s after a sip (old pal())
    if (!past) {
      const hu = happyAfterSip(waterState.palLast, w.todayTotal, Date.now(), waterState.bootAt, waterState.happyUntil);
      waterState.palLast = w.todayTotal;
      if (hu !== waterState.happyUntil) {
        waterState.happyUntil = hu;
        waterState.emit();
        setTimeout(waterState.emit, 5100);
      }
    }
    // one plan at a time: the wp2 plan hides the old plan cards and the nudge
    document.body.classList.toggle('wp2-on', !!v2Plan(now));
  });
  useEffect(() => () => document.body.classList.remove('wp2-on'), []);
  // a one-time tip about the gestures (round 2, ~10267): a kit toast above the tab bar since the Home restyle (PR #15)
  useEffect(() => {
    const t = setTimeout(() => {
      if (isPast() || lsGet(KEYS.tipPour)) return;
      setPref(KEYS.tipPour, '1');
      showToast(readLook() === 'worlds' ? POUR_TIP_WORLDS : POUR_TIP, { icon: 'info', duration: 5000 });
    }, 3500);
    return () => clearTimeout(t);
  }, []);
}

/** All water sheets and the always-on water parts. */
export function WaterLayer() {
  useStore();
  useUi();
  useWatchers();
  const P = isPast() ? null : v2Plan(new Date());
  return (
    <>
      <WaterSizesSheet />
      <QuickSheet />
      <BottleSheet />
      <WaterPlanSheet />
      <SignalSheet />
      <WalkSheet P={P} />
      <DayPull />
      <div id="ff-live" className="sr-live" aria-live="polite"></div>
    </>
  );
}
