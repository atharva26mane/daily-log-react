// The History header forest (the second `.forest` of the old page): four `.f-layer`s of pines from `buildForest(1)`
// (old index.html ~5079-5136, mounted ~5178-5186), the `.forest-fx` leaves and fireflies that `buildFx` appended
// (~5233-5245), the scroll parallax `onWorldScroll` (~5161-5176) and the tap sway (~5180-5185).
// Animations are the old CSS ones (sway, rustle, leaf, glow, wander); reduced motion turns them off in the copied CSS
// and skips the parallax, as the old `calmMotion` did. Logic: src/lib/forest/pines.ts.
import { useEffect, useMemo, useRef, type CSSProperties, type RefObject } from 'react';
import { forestFx, forestLayers, HISTORY_FOREST_IDX, LEAF_D, parallaxTransform } from '../../lib/forest/pines';

let layersCache: ReturnType<typeof forestLayers> | null = null;
const layers = () => (layersCache ||= forestLayers(HISTORY_FOREST_IDX));

function calmMotion(): boolean {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

/** Old `onWorldScroll`: one rAF per burst of scroll events; each layer drifts down at its own speed. */
export function useForestParallax(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (calmMotion()) return;
    let tick = false;
    let live = true;
    const run = () => {
      if (tick) return;
      tick = true;
      requestAnimationFrame(() => {
        tick = false;
        const el = ref.current;
        if (!live || !el) return;
        const y = window.scrollY || 0;
        el.querySelectorAll<HTMLElement>('.f-layer').forEach((l) => {
          l.style.transform = parallaxTransform(y, Number(l.dataset.speed) || 0);
        });
      });
    };
    window.addEventListener('scroll', run, { passive: true });
    return () => {
      live = false;
      window.removeEventListener('scroll', run);
    };
  }, [ref]);
}

/** `.forest` in the History `.sky`. Tap: the trees sway (restart the rustle animation). */
export function HistoryForest() {
  const ref = useRef<HTMLDivElement>(null);
  const fx = useMemo(() => forestFx(), []);
  useForestParallax(ref);
  const sway = () => {
    const el = ref.current;
    if (!el) return;
    el.classList.remove('sway');
    void el.offsetWidth;
    el.classList.add('sway');
  };
  return (
    <div className="forest" aria-hidden="true" ref={ref} onClick={sway}>
      {layers().map((l, i) => (
        <div key={i} className="f-layer" data-speed={l.speed} dangerouslySetInnerHTML={{ __html: l.svg }} />
      ))}
      <div className="forest-fx" aria-hidden="true">
        {fx.leaves.map((f, i) => (
          <div
            key={'l' + i}
            className={'leaf' + (f.alt ? ' alt' : '')}
            style={
              {
                left: f.left,
                '--dx': f.dx,
                animationDuration: f.duration,
                animationDelay: f.delay,
              } as CSSProperties
            }
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d={LEAF_D} />
            </svg>
          </div>
        ))}
        {fx.flies.map((f, i) => (
          <i key={'f' + i} className="fly" style={{ left: f.left, top: f.top, animationDelay: f.delay }}></i>
        ))}
      </div>
    </div>
  );
}
