// Shared moving parts of the worlds: the stage (designed at 390 px wide, zoomed to the phone), wind gusts, and things
// that stop moving when nobody sees them (app in the background, scenery off screen, "reduce motion").
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { reducedMotion } from '../today/homeBus';
import type { WorldModel } from './types';

export const DESIGN_W = 390;
export const MAX_W = 480;

const StageRef = createContext<RefObject<HTMLDivElement | null> | null>(null);
/** The stage element of this world. */
export function useStage(): RefObject<HTMLDivElement | null> {
  const r = useContext(StageRef);
  if (!r) throw new Error('useStage outside Stage');
  return r;
}

/**
 * Runs f on each match inside the stage, unless the person asked for calm motion. Zones that are off screen are left
 * out: nobody sees them move, and the phone would still have to work for it.
 */
export function animateAll(root: HTMLElement | null, q: string, f: (el: HTMLElement) => void): void {
  if (!root || reducedMotion()) return;
  root.querySelectorAll<HTMLElement>(q).forEach((n) => {
    if (!n.closest('.wd-off')) f(n);
  });
}

const GUST_MS = 3000;
/** things a gust is moving right now */
const blown = new WeakSet<HTMLElement>();

/** One thing in the wind. Its own slow sway stands still meanwhile and goes on from the same spot, so there is one
 * movement to draw, not two on top of each other. */
function bend(n: HTMLElement): void {
  if (!n.isConnected) return void blown.delete(n);
  const a = Number(n.dataset.a) || 2;
  n.style.animationPlayState = 'paused';
  const now = getComputedStyle(n).transform;
  const k = (d: number) => (now && now !== 'none' ? now + ' ' : '') + 'skewX(' + d + 'deg)';
  const end = () => {
    n.style.animationPlayState = '';
    blown.delete(n);
  };
  const g = n.animate(
    [
      { transform: k(0) },
      { transform: k(-a), offset: 0.2 },
      { transform: k(a * 0.6), offset: 0.46 },
      { transform: k(-a * 0.34), offset: 0.7 },
      { transform: k(0) },
    ],
    { duration: GUST_MS, easing: 'ease-in-out' },
  );
  g.onfinish = end;
  g.oncancel = end;
}

/** A gust: every [data-t] (its x) that is on the screen sways once, data-a degrees, from the right to the left. */
export function gust(root: HTMLElement | null): void {
  const seen: HTMLElement[] = [];
  animateAll(root, '[data-t]', (n) => {
    if (typeof n.animate !== 'function' || blown.has(n)) return;
    const r = n.getBoundingClientRect();
    if (r.bottom > -40 && r.top < window.innerHeight + 40) seen.push(n);
  });
  for (const n of seen) {
    blown.add(n);
    setTimeout(bend, (390 - (Number(n.dataset.t) || 0)) * 2.2, n);
  }
}

/** A finger is scrolling: extra one-off movements wait, so the phone's time goes to the scroll. */
const SCROLL_QUIET_MS = 350;
let scrolledAt = -SCROLL_QUIET_MS;
if (typeof window !== 'undefined')
  window.addEventListener('scroll', () => (scrolledAt = performance.now()), { capture: true, passive: true });
export const scrolling = () => performance.now() - scrolledAt < SCROLL_QUIET_MS;

/** Calls f now and then while the app is in front (never with calm motion). */
export function useEvery(ms: number, f: () => void): void {
  const cb = useRef(f);
  useEffect(() => {
    cb.current = f;
  });
  useEffect(() => {
    if (reducedMotion()) return;
    const t = setInterval(() => {
      if (!document.hidden && !scrolling()) cb.current();
    }, ms);
    return () => clearInterval(t);
  }, [ms]);
}

/**
 * The world's page. Everything inside is laid out at 390 px and zoomed to the real width (up to 480 px).
 * `className` scopes the world's CSS. Scenery inside [data-zone] pauses while it is off screen.
 */
export function Stage({
  className,
  children,
  style,
  label,
  m,
}: {
  className: string;
  children: ReactNode;
  /** puts data-part (dawn, day, dusk, night), data-weather and data-reached on the stage for the CSS */
  m: WorldModel;
  style?: CSSProperties;
  label: string;
}) {
  const outer = useRef<HTMLElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const zones = useRef<{ io: IntersectionObserver; seen: WeakSet<Element> } | null>(null);
  const [z, setZ] = useState(1);
  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const fit = () => {
      const w = Math.min(MAX_W, el.clientWidth);
      if (w > 0) setZ(Math.round((w / DESIGN_W) * 1000) / 1000);
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = inner.current;
    if (!el) return;
    const vis = () => el.classList.toggle('wd-hidden', document.hidden);
    vis();
    document.addEventListener('visibilitychange', vis);
    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(
        (es) => es.forEach((e) => e.target.classList.toggle('wd-off', !e.isIntersecting)),
        { rootMargin: '120px 0px' },
      );
      zones.current = { io, seen: new WeakSet() };
    }
    return () => {
      document.removeEventListener('visibilitychange', vis);
      zones.current?.io.disconnect();
      zones.current = null;
    };
  }, []);
  // a zone can come later (a card shown again, the first entry of the day): each one is watched once
  useEffect(() => {
    const z = zones.current;
    if (!z) return;
    inner.current?.querySelectorAll('[data-zone]').forEach((n) => {
      if (z.seen.has(n)) return;
      z.seen.add(n);
      z.io.observe(n);
    });
  });
  return (
    <main ref={outer} className="wd-outer" id="world" aria-label={label}>
      <div
        ref={inner}
        className={'wd ' + className}
        data-part={m.part}
        data-weather={m.weather || undefined}
        data-reached={m.water.reached ? '1' : undefined}
        style={{ ...style, zoom: z } as CSSProperties}
      >
        <StageRef.Provider value={inner}>{children}</StageRef.Provider>
      </div>
    </main>
  );
}

/** One picture of the scenery: placed at 390 px design coordinates, never read out, never tapped. */
export function Pic({
  src,
  x,
  y,
  w,
  h,
  t,
  a,
  className,
  style,
}: {
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** its x for the gust; leave out for things the wind does not move */
  t?: number;
  /** how far the gust bends it, degrees */
  a?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      className={'wd-pic' + (className ? ' ' + className : '')}
      data-t={t}
      data-a={a}
      style={{ left: x, top: y, width: w, height: h, ...style }}
    />
  );
}

/** The water number counts to its new value. */
export function useCount(value: number, ms = 700): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current;
    if (a === value) return;
    if (reducedMotion() || document.hidden) {
      from.current = value;
      setShown(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const v = Math.round(a + (value - a) * (1 - Math.pow(1 - p, 3)));
      from.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // a phone that draws no frames still ends on the right number
    const end = setTimeout(() => {
      cancelAnimationFrame(raf);
      from.current = value;
      setShown(value);
    }, ms + 200);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(end);
    };
  }, [value, ms]);
  return shown;
}
