// The scenery band at the top of every other screen (Water, History, More, Settings...): a short, moving piece of the
// chosen world behind the page title. Shows nothing extra in the previous design.
// The art of each world is its own lazy file (bands/<world>.tsx): the band has its full height and sky from the first
// frame, the art fades in over it, and if it cannot load (offline, a crash) the sky stays and the title still works.
import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { useStore } from '../../app/useStore';
import { readLook } from '../../app/body';
import { heroPart } from '../../lib/home/hero';
import { HOME_REDRAW_MS } from '../../lib/home/tabs';
import { worldOf, type WorldId } from '../../lib/settings/look';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { useNow } from '../today/homeBus';
import type { BandArtProps, BandView } from './bands/shared';
import { worldWeather } from './model';
import { DESIGN_W, gust, useEvery } from './stage';
import './band.css';

export type BandScreen = 'water' | 'history' | 'more' | 'settings' | 'insights' | 'friends' | 'ai' | 'welcome' | 'auth';

const ART: Record<WorldId, ComponentType<BandArtProps>> = {
  forest: lazy(() => import('./bands/forest')),
  volcano: lazy(() => import('./bands/volcano')),
  himalaya: lazy(() => import('./bands/himalaya')),
  ocean: lazy(() => import('./bands/ocean')),
  monsoon: lazy(() => import('./bands/monsoon')),
};

/** Which piece of the world each screen shows: 'wide' = its best known view, 'water' = where its water is, 'deep' =
 * further inside. `flip` mirrors it, so two screens with the same piece still look different. */
const VIEWS: Record<BandScreen, { view: BandView; flip?: boolean }> = {
  water: { view: 'water' },
  history: { view: 'wide' },
  more: { view: 'wide', flip: true },
  settings: { view: 'deep' },
  insights: { view: 'water', flip: true },
  friends: { view: 'wide' },
  ai: { view: 'deep', flip: true },
  welcome: { view: 'wide', flip: true },
  auth: { view: 'wide' },
};

/** body[data-wx] (Settings > Weather sky), live: the attribute is watched, so new weather shows at once. */
function watchWx(cb: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => {};
  const mo = new MutationObserver(cb);
  mo.observe(document.body, { attributes: true, attributeFilter: ['data-wx'] });
  return () => mo.disconnect();
}
const readWx = () => document.body.dataset.wx || '';

class ArtGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function BandScene({ world, screen }: { world: WorldId; screen: BandScreen }) {
  const art = useRef<HTMLDivElement>(null);
  const [z, setZ] = useState(1);
  const part = heroPart(useNow(HOME_REDRAW_MS));
  const weather = worldWeather(useSyncExternalStore(watchWx, readWx));
  useLayoutEffect(() => {
    const el = art.current;
    if (!el) return;
    const fit = () => {
      if (el.clientWidth > 0) setZ(Math.round((el.clientWidth / DESIGN_W) * 1000) / 1000);
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // nothing moves while the band is scrolled away or the app is in the background
  useEffect(() => {
    const el = art.current;
    if (!el) return;
    let seen = true;
    const set = () => el.classList.toggle('wband-off', !seen || document.hidden);
    set();
    document.addEventListener('visibilitychange', set);
    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((es) => {
        seen = es[es.length - 1].isIntersecting;
        set();
      });
      io.observe(el);
    }
    return () => {
      document.removeEventListener('visibilitychange', set);
      io?.disconnect();
    };
  }, []);
  const blow = () => {
    if (art.current && !art.current.classList.contains('wband-off')) gust(art.current);
  };
  useEvery(12000, blow);
  const Art = ART[world];
  const { view, flip } = VIEWS[screen];
  return (
    <div
      ref={art}
      className="wband-art"
      aria-hidden="true"
      data-part={part}
      data-weather={weather || undefined}
      data-view={view}
      onPointerDown={blow}
    >
      <div className="wband-in" data-flip={flip ? '1' : undefined} style={{ zoom: z } as CSSProperties}>
        <ArtGuard>
          <Suspense fallback={null}>
            <Art key={world} part={part} weather={weather} view={view} />
          </Suspense>
        </ArtGuard>
      </div>
      <div className="wband-edge" />
    </div>
  );
}

/** `title` keeps the screen's own heading element and id: pass the element, not only text. */
export function WorldBand({
  screen,
  title,
  children,
}: {
  screen: BandScreen;
  title: ReactNode;
  children?: ReactNode;
}) {
  useStore();
  if (readLook() !== 'worlds')
    return (
      <>
        {title}
        {children}
      </>
    );
  const w = worldOf(lsGet(KEYS.theme));
  return (
    <div className="wband" data-screen={screen} data-band={w}>
      <BandScene world={w} screen={screen} />
      <div className="wband-text">
        {title}
        {children}
      </div>
    </div>
  );
}
