// SVG pictures of the water screens, copied from the old app as JSX.
import { WC } from './palette.svg';

/** Water plan v1 icons (old IC_DROP, IC_FORK, IC_ACT, IC_BUSY). */
export const IcDrop = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3.5c3.2 4 6 7.4 6 10.6a6 6 0 0 1-12 0c0-3.2 2.8-6.6 6-10.6z" />
  </svg>
);
export const IcFork = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 21V3c-2 1.5-3 4-3 7h3" />
  </svg>
);
export const IcAct = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M13 4.5a1.5 1.5 0 1 1 0 .01M7 21l3-6 3 2v4M9.5 9.5 12 8l3 3 3 1M6 13l2-4" />
  </svg>
);
export const IcBusy = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4l2.5 2" />
  </svg>
);

/** wp2 card drop (old DROP of the wp2 block). */
export const Wp2Drop = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3c3.2 4 6 7 6 10.5A6 6 0 0 1 6 13.5C6 10 8.8 7 12 3z" />
  </svg>
);

/** The bottle strip icon (old ICON of the bottle block). */
export const BottleIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M10 2h4" />
    <path d="M9 6h6" />
    <path d="M8.5 6A2.5 2.5 0 0 0 6 8.5V20a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8.5A2.5 2.5 0 0 0 15.5 6" />
    <path d="M6 12h12" />
  </svg>
);

/** The tank's two waves. */
export const TankWaves = () => (
  <>
    <svg className="wave w2" viewBox="0 0 400 22" preserveAspectRatio="none">
      <path d="M0 11 Q50 2 100 11 T200 11 T300 11 T400 11 V22 H0Z" />
    </svg>
    <svg className="wave" viewBox="0 0 400 22" preserveAspectRatio="none">
      <path d="M0 11 Q50 0 100 11 T200 11 T300 11 T400 11 V22 H0Z" />
    </svg>
  </>
);

/** The crab pal on the tank. */
export const PalCrab = () => (
  <svg viewBox="0 0 60 46" aria-hidden="true">
    <path className="pl" d="M18 34 L11 40 M20 37 L15 44 M42 34 L49 40 M40 37 L45 44" />
    <path className="claw l pb" d="M17 28 C9 27 5 20 8 14 C10 16 12 18 15 18 C13 14 14 11 16 10 C19 14 20 22 17 28Z" />
    <path
      className="claw r pb"
      d="M43 28 C51 27 55 20 52 14 C50 16 48 18 45 18 C47 14 46 11 44 10 C41 14 40 22 43 28Z"
    />
    <ellipse className="pb" cx="30" cy="31" rx="15" ry="10" />
    <path className="stalk" d="M25 23 L24 14 M35 23 L36 14" />
    <g className="e-open">
      <circle className="ew" cx="24" cy="12" r="3.6" />
      <circle className="ep" cx="24.4" cy="12.4" r="1.7" />
      <circle className="ew" cx="36" cy="12" r="3.6" />
      <circle className="ep" cx="36.4" cy="12.4" r="1.7" />
    </g>
    <g className="lid">
      <path d="M20.4 12 A3.6 3.6 0 0 1 27.6 12Z" />
      <path d="M32.4 12 A3.6 3.6 0 0 1 39.6 12Z" />
    </g>
    <g className="e-shut">
      <path className="ink" d="M21 12.5 Q24 14.5 27 12.5 M33 12.5 Q36 14.5 39 12.5" />
    </g>
    <g className="e-joy">
      <path className="ink" d="M21 13 Q24 9 27 13 M33 13 Q36 9 39 13" />
    </g>
    <path className="m-smile ink" d="M26 32 Q30 35.5 34 32" />
    <ellipse className="m-o" cx="30" cy="33" rx="2.2" ry="2.6" fill={WC.crabMouth} />
    <text className="zz" x="44" y="8" fontSize="10" fontWeight="700" fill={WC.crabZ}>
      z
    </text>
  </svg>
);

/** Bottle pace picture: filled by the amount left (old bottleSvg). */
export function PaceBottle({ frac }: { frac: number }) {
  const h = 50 * Math.max(0, Math.min(1, frac));
  const y = 60 - h;
  return (
    <svg viewBox="0 0 34 64" aria-hidden="true">
      <defs>
        <clipPath id="bpClip">
          <path d="M12 2h10v6l5 5v47a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V13l5-5z" />
        </clipPath>
      </defs>
      <g clipPath="url(#bpClip)">
        <rect x="0" y="0" width="34" height="64" style={{ fill: 'var(--water-soft)' }} />
        <rect
          className="bp-fill"
          x="0"
          y={y.toFixed(1)}
          width="34"
          height={(h + 4).toFixed(1)}
          style={{ fill: 'var(--water)' }}
        />
      </g>
      <path
        d="M12 2h10v6l5 5v47a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V13l5-5z"
        fill="none"
        style={{ stroke: 'var(--text-3)' }}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The big bottle on the bottle plan card: the water drains as you drink, with two slow waves on top and a mark
 * every 100 ml (a number every 200 ml). `frac` = what is left (0 to 1), `size` = the bottle in ml.
 */
export function BigBottle({ frac, size }: { frac: number; size: number }) {
  const f = Math.max(0, Math.min(1, frac));
  const y = 288 - f * 218;
  const marks: number[] = [];
  for (let m = 100; m < size; m += 100) marks.push(m);
  const bodyPath =
    'M58 18 L82 18 L82 48 C82 70 118 78 118 108 L118 270 Q118 288 100 288 L40 288 Q22 288 22 270 L22 108 C22 78 58 70 58 48 Z';
  return (
    <svg viewBox="-6 0 170 300" aria-hidden="true">
      <defs>
        <clipPath id="bbClip">
          <path d={bodyPath} />
        </clipPath>
      </defs>
      <rect
        x="22"
        y="60"
        width="96"
        height="228"
        clipPath="url(#bbClip)"
        style={{ fill: 'var(--water-soft)' }}
        opacity=".35"
      />
      <g clipPath="url(#bbClip)">
        <g className="bb-level" style={{ transform: 'translateY(' + y.toFixed(1) + 'px)' }}>
          <g className="bb-wave bb-w2">
            <path
              d="M-140 0 q35 -8 70 0 t70 0 t70 0 t70 0 t70 0 t70 0 V320 H-140Z"
              style={{ fill: 'var(--water-soft)' }}
              opacity=".8"
            />
          </g>
          <g className="bb-wave">
            <path d="M-140 4 q35 8 70 0 t70 0 t70 0 t70 0 t70 0 t70 0 V320 H-140Z" style={{ fill: 'var(--water)' }} />
          </g>
        </g>
      </g>
      <path d={bodyPath} fill="none" style={{ stroke: 'var(--text-2)' }} strokeWidth="3" strokeLinejoin="round" />
      <rect x="52" y="4" width="36" height="14" rx="4" style={{ fill: 'var(--text-2)' }} />
      {marks.map((m) => {
        const my = 288 - (m / size) * 218;
        const long = (m / 100) % 2 === 0;
        return (
          <g key={m}>
            <line x1="122" x2={long ? 134 : 128} y1={my} y2={my} style={{ stroke: 'var(--text-3)' }} strokeWidth="2" />
            {long ? (
              <text x="137" y={my + 4} fontSize="11" style={{ fill: 'var(--text-3)' }}>
                {m}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
