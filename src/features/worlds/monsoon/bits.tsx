// Small moving pieces the zones of Monsoon Ghats share: rain, falling water, spray, rings on the water, stacked rock.
import type { CSSProperties } from 'react';
import { seededRandom } from '../../../lib/home/hero';
import cliff from '../../../assets/worlds/monsoon/w5_cliff.webp';
import pool from '../../../assets/worlds/monsoon/w5_pool.webp';
import { Pic } from '../stage';

export const vars = (v: Record<string, string | number>) => v as CSSProperties;

/** Rain (or snow) over its parent. The far layer is thin, the near one longer and faster. */
export function Rain({ className }: { className?: string }) {
  return (
    <div className={'mg-rain' + (className ? ' ' + className : '')} aria-hidden="true">
      <i className="mg-r2" />
      <i className="mg-r1" />
      <i className="mg-snow" />
    </div>
  );
}

/** A thin waterfall far away on the ghats: x is its middle. */
export function Fall({ x, y, w, h, s = 1.1 }: { x: number; y: number; w: number; h: number; s?: number }) {
  return (
    <span className="mg-fall" style={{ left: x - w / 2, top: y, width: w, height: h }}>
      <i style={{ backgroundSize: w * 1.5 + 'px 90px', animationDuration: s + 's' }} />
    </span>
  );
}

/** Spray where falling water lands. */
export function Spray({ n = 2 }: { n?: number }) {
  return (
    <span className="mg-spray" aria-hidden="true">
      {Array.from({ length: n }, (_, k) => (
        <i
          key={k}
          style={vars({
            '--x': (k % 2 ? 1 : -1) * (10 + k * 4) + 'px',
            left: -26 + (k * 34) / n,
            animationDuration: 1.5 + k * 0.17 + 's',
            animationDelay: -k * 0.6 + 's',
          })}
        />
      ))}
    </span>
  );
}

/** Rings where drops hit the water, always at the same places. */
export function Rings({ n, h, seed }: { n: number; h: number; seed: number }) {
  const r = seededRandom(seed);
  return (
    <div className="mg-rings" aria-hidden="true">
      {Array.from({ length: n }, (_, k) => (
        <i
          key={k}
          style={{
            left: Math.round(10 + r() * 330),
            top: Math.round(r() * h),
            animationDuration: (1.2 + r()).toFixed(2) + 's',
            animationDelay: '-' + (r() * 2).toFixed(2) + 's',
          }}
        />
      ))}
    </div>
  );
}

/**
 * Rock or river that is as long as its zone: copies overlap, every second one mirrored, the upper one in front, so its
 * soft lower edge hides the next one's top. Cut at the zone's end.
 */
export function Stack({ art, n }: { art: 'cliff' | 'pool'; n: number }) {
  const c = art === 'cliff' ? { src: cliff, h: 700, step: 550 } : { src: pool, h: 310, step: 262 };
  return (
    <div className={'mg-stack mg-stack-' + art} aria-hidden="true">
      {Array.from({ length: n }, (_, k) => (
        <Pic
          key={k}
          src={c.src}
          x={0}
          y={k * c.step}
          w={390}
          h={c.h}
          style={{ zIndex: n - k, transform: k % 2 ? 'scaleX(-1)' : undefined }}
        />
      ))}
    </div>
  );
}

const P: Record<'rain' | 'sun' | 'undo', string> = {
  rain: 'M7 14a4 4 0 0 1 .5-8A5.500 5.500 0 0 1 18 7.500 3.300 3.300 0 0 1 17.500 14zM8.500 17.500l-1 3M12.500 17.500l-1 3M16.500 17.500l-1 3',
  sun: 'M7.800 12a4.200 4.200 0 1 0 8.400 0a4.200 4.200 0 1 0-8.400 0M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800',
  undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2',
};
export function Mark({ name, size }: { name: keyof typeof P; size: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.200"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={P[name]} />
    </svg>
  );
}
