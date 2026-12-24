// Small pieces every band's art is made of. A band is drawn on a 390 x 200 board that stands on the lower edge of the
// band (y = 200 is that edge) and is zoomed to the phone's width; the sky behind it fills whatever is above.
import type { CSSProperties, ReactNode } from 'react';
import type { HeroPart } from '../../../lib/home/hero';
import type { WorldWeather } from '../types';

export type BandView = 'wide' | 'water' | 'deep';
export interface BandArtProps {
  part: HeroPart;
  weather: WorldWeather;
  view: BandView;
}

/** One picture. `t` (its x) and `a` (degrees) let a gust bend it; `anim` is a CSS animation. */
export function P({
  src,
  x,
  y,
  w,
  h,
  t,
  a,
  anim,
  style,
}: {
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  t?: number;
  a?: number;
  anim?: string;
  style?: CSSProperties;
}) {
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      decoding="async"
      data-t={t}
      data-a={a}
      style={{ left: x, top: y, width: w, height: h, animation: anim, ...style }}
    />
  );
}

/** A plain box of the board (sprites, falls, glows). */
export function B({
  x,
  y,
  w,
  h,
  className,
  anim,
  style,
  children,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  className?: string;
  anim?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  return (
    <span className={className} style={{ left: x, top: y, width: w, height: h, animation: anim, ...style }}>
      {children}
    </span>
  );
}

/** A tree standing on y: x is the middle of its foot. `ratio` = width / height of the picture. */
export function Tree({
  src,
  x,
  y,
  h,
  ratio,
  s,
  a = 4,
}: {
  src: string;
  x: number;
  y: number;
  h: number;
  ratio: number;
  /** seconds of one sway */
  s: number;
  a?: number;
}) {
  const w = Math.round(h * ratio);
  return (
    <P
      src={src}
      x={Math.round(x - w / 2)}
      y={y - h}
      w={w}
      h={h}
      t={Math.max(0, x)}
      a={a}
      anim={`wb-sway ${s}s ease-in-out -${(x % 5) + 1}s infinite`}
      style={{ transformOrigin: '50% 100%' }}
    />
  );
}

const STARS = Array.from({ length: 34 }, (_, i) => {
  const f = (k: number) => {
    const v = Math.sin((i + 1) * k) * 43758.5453;
    return v - Math.floor(v);
  };
  return { x: 6 + f(12.9898) * 378, y: -70 + f(78.233) * 180, r: 0.6 + f(39.425) * 0.9, o: 0.4 + f(3.71) * 0.6 };
});

/** Stars: most stand still, one group of them twinkles as a whole (one animation, not one per star). */
export function Stars({ show }: { show: boolean }) {
  if (!show) return null;
  const dot = (s: (typeof STARS)[number], i: number) => (
    <circle key={i} cx={s.x.toFixed(1)} cy={s.y.toFixed(1)} r={s.r.toFixed(1)} opacity={s.o.toFixed(2)} />
  );
  return (
    <svg className="wband-stars" viewBox="0 -80 390 200" width="390" height="200" style={{ left: 0, top: -80 }}>
      <g>{STARS.slice(0, 22).map(dot)}</g>
      <g className="wband-twinkle">{STARS.slice(22).map(dot)}</g>
    </svg>
  );
}

/** Sun or moon. */
export function Light({ part, x = 176, y = 62 }: { part: HeroPart; x?: number; y?: number }) {
  const low = part === 'dawn' || part === 'dusk';
  return (
    <B x={x} y={low ? y + 34 : part === 'day' ? y + 22 : y} w={46} h={46} className={'wband-light wband-light-' + part}>
      {part === 'night' && (
        <svg viewBox="0 0 24 24" width="46" height="46">
          <path d="M17.500 14.800A7.600 7.600 0 1 1 9.600 5.200a6.200 6.200 0 0 0 7.900 9.600z" fill="#fbf3d6" />
        </svg>
      )}
    </B>
  );
}

/** One bird, far away. */
export function Bird({ y = 56, delay = 8, s = 30 }: { y?: number; delay?: number; s?: number }) {
  return (
    <span className="wband-bird" style={{ left: 0, top: y, animation: `wb-fly ${s}s linear -${delay}s infinite` }}>
      <svg viewBox="0 0 30 14" width="18" height="9">
        <path d="M1 3C6 1 11 4 15 9C19 4 24 1 29 3C24 3 19 7 15 12C11 7 6 3 1 3Z" fill="#27424a" />
      </svg>
    </span>
  );
}

const FLAKES = Array.from({ length: 26 }, (_, i) => [(i * 67) % 390, (i * 43) % 220, 1 + (i % 3) * 0.7] as const);

/** The real weather in front of the scenery. */
export function Weather({ weather }: { weather: WorldWeather }) {
  if (weather === 'rain' || weather === 'storm')
    return (
      <>
        <B x={0} y={-320} w={470} h={860} className="wband-rain" />
        {weather === 'storm' && <B x={-10} y={-160} w={410} h={380} className="wband-flash" />}
      </>
    );
  if (weather === 'snow')
    return (
      <>
        {[0, 1].map((k) => (
          <svg
            key={k}
            viewBox="0 0 390 220"
            width="390"
            height="220"
            fill="#ffffff"
            style={{ left: 0, top: -20, animation: `wb-snow ${k ? 13 : 9}s linear -${k ? 6 : 0}s infinite` }}
          >
            {FLAKES.map(([x, y, r], i) => i % 2 === k && <circle key={i} cx={x} cy={y} r={r} opacity=".9" />)}
          </svg>
        ))}
      </>
    );
  if (weather === 'fog') return <B x={-120} y={40} w={640} h={150} className="wband-fog" />;
  return null;
}
