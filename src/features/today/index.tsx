// The today page: Home and Water are two views of one page, like the old #main-screen (old index.html ~1808-1953).
// body.hx-home / body.hx-water come from App; a past day shows everything (body.hx-past, home-next `apply` ~2880-2888).
// Home today is built from the design kit (HomeNext, old repo PR #15): the morning card, Talk to AI / Add, the entry
// cards, the strips and the to-do card stay in the page but are hidden on Home today (home.css), as in the old page.
import { lazy, Suspense, useEffect, useLayoutEffect } from 'react';
import { readLook } from '../../app/body';
import { LoadBoundary } from '../../app/LoadBoundary';
import { ui, useUi } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { HOME_ENTER_ANIM_MS } from '../../lib/home/tabs';
import { scopeThemes } from '../../lib/home/themeScope';
import { TodoCard, TodoStrip } from '../todos/TodoCard';
import { activeKey, onTdCheckCapture, viewingPastDay } from './actions';
import { DayCards } from './DayCards';
import { Header } from './Header';
import { HomeActions, Morning, OfflineBar, Proverb } from './HomeCards';
import { HomeNext } from './HomeNext';
import { CountsHome } from '../counts/Home';
import { HealthCards } from '../reminders/Health';
import { TrackHome } from '../track/HomeTrack';
import { lazyWorld, WorldGuard } from '../worlds/guard';
import { useNow } from './homeBus';
import { GroundFx, HomeBg, SkyFx, ThemeBg, TreeScene, useMood } from './Scene';
import { ForestStrip, PlanStrip, SnippetsStrip } from './Strips';

export { homeBus } from './homeBus';

/**
 * The Water view comes in the water file (with the water sheets), loaded right after the first screen
 * (app/Screens.tsx). It shows once the sheets are in, as before: the water watchers there set what the tank
 * shows first (no count-up from 0 on the first visit).
 */
const WaterView = lazy(() =>
  Promise.all([import('../water'), ui.sheetsIn()]).then(([m]) => ({ default: m.WaterView })),
);

/** The living worlds (src/features/worlds): Home and Water as one tall moving scene. The previous design stays below. */
const WorldPage = lazyWorld<{ view: 'home' | 'water' }>(() =>
  import('../worlds').then((m) => ({ default: m.WorldPage })),
);

/** A past day in the living worlds: a scenery band with the way back, instead of the old sky and trees. */
const PastTop = lazy(() => import('../history/PastTop').then((m) => ({ default: m.PastTop })));

/** Past-day body classes. App sets hx-home / hx-water in its own effect, which runs after ours, so apply again. */
function usePastClasses(past: boolean, view: 'home' | 'water') {
  useEffect(() => {
    const apply = () => {
      const b = document.body;
      b.classList.toggle('hx-past', past);
      b.classList.toggle('past-day', past);
      if (past) b.classList.remove('hx-home', 'hx-water');
      else {
        b.classList.toggle('hx-home', view === 'home');
        b.classList.toggle('hx-water', view === 'water');
      }
    };
    apply();
    const t = setTimeout(apply, 0);
    return () => clearTimeout(t);
  }, [past, view]);
  useEffect(
    () => () => {
      document.body.classList.remove('hx-past', 'past-day');
    },
    [],
  );
}

/**
 * Volcano / Himalaya colour rules are switched off on Home and Water, once, when the page first shows (old home-next
 * `boot` -> `scopeThemes`, ~2934-2960). Tried again on a later mount until the style sheets were there to change.
 */
let themesScoped = false;
function useScopedThemes() {
  useLayoutEffect(() => {
    if (themesScoped) return;
    try {
      themesScoped = scopeThemes(document.styleSheets) > 0;
    } catch {
      /* ignore, like the old try/catch */
    }
  }, []);
}

/** Cards of the view that just opened rise in, once (home-next `enter`). */
function useEnterAnim(view: 'home' | 'water') {
  useEffect(() => {
    const b = document.body;
    b.classList.remove('hx-anim');
    void b.offsetWidth;
    b.classList.add('hx-anim');
    const t = setTimeout(() => b.classList.remove('hx-anim'), HOME_ENTER_ANIM_MS);
    return () => clearTimeout(t);
  }, [view]);
}

export function TodayPage({ view }: { view: 'home' | 'water' }) {
  useUi();
  useStore();
  // day rollover: a new day after 4 AM shows by itself (old renderMain each minute)
  const now = useNow(60000);
  const past = viewingPastDay(now);
  const dayKey = activeKey(now);
  usePastClasses(past, view);
  useEnterAnim(view);
  useMood(past);
  useScopedThemes();
  useEffect(() => {
    document.addEventListener('click', onTdCheckCapture, true);
    return () => document.removeEventListener('click', onTdCheckCapture, true);
  }, []);

  if (readLook() === 'worlds' && !past)
    return (
      <>
        <WorldGuard>
          <Suspense fallback={<div className="wd-wait" />}>
            <WorldPage view={view} />
          </Suspense>
        </WorldGuard>
        <OfflineBar />
      </>
    );

  return (
    <>
      <div id="main-screen" className="screen active">
        {readLook() === 'worlds' ? (
          <Suspense fallback={<div className="hist-past-wait" />}>
            <PastTop dayKey={dayKey} />
          </Suspense>
        ) : (
          <>
            <HomeBg />
            <ThemeBg />
            <div className="sky has-scene">
              <SkyFx />
              <div className="container">
                <Header dayKey={dayKey} past={past} />
              </div>
              <TreeScene />
            </div>
          </>
        )}

        <div className="ground">
          <GroundFx />
          <div className="container">
            <HomeNext view={view} />
            {!past && <HealthCards />}
            <Proverb past={past} />
            <Morning past={past} />
            <TodoCard />
            <TrackHome past={past} />
            {view === 'home' && !past && (
              <LoadBoundary>
                <CountsHome />
              </LoadBoundary>
            )}
            {(view === 'water' || past) && (
              <LoadBoundary>
                <Suspense fallback={null}>
                  <WaterView />
                </Suspense>
              </LoadBoundary>
            )}
            <TodoStrip />
            <PlanStrip past={past} />
            <SnippetsStrip past={past} />
            <ForestStrip past={past} />
            <HomeActions dayKey={dayKey} past={past} />
            <DayCards dayKey={dayKey} past={past} />
          </div>
        </div>

        <div className="theme-end" aria-hidden="true"></div>

        <div className="edge-blur" aria-hidden="true">
          <i></i>
          <i></i>
          <i></i>
          <i></i>
        </div>
      </div>
      <OfflineBar />
    </>
  );
}
