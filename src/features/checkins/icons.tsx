// Check-in icons (old `I`, `face`, `dropSvg` of the check-in block, index.html ~11789-11819). Same paths.
import type { CSSProperties, ReactNode } from 'react';
import { C } from '../../design/jsPalette';

const PATHS: Record<string, ReactNode> = {
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />,
  bed: (
    <>
      <path d="M3 18v-8M3 14h18v4M21 18v-4a3 3 0 0 0-3-3h-7v3" />
      <circle cx="7" cy="11" r="1.6" />
    </>
  ),
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  eye: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  drop: <path d="M12 3c3.2 4 6 7 6 10.5A6 6 0 0 1 6 13.5C6 10 8.8 7 12 3z" />,
  run: (
    <>
      <circle cx="14" cy="4.5" r="1.8" />
      <path d="M7 21l3-6 3 2v5M10 15l1-5 3 2 3 1M8 9l3-1.5" />
    </>
  ),
  plate: (
    <>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M2 5v5M4 5v5M3 10v9M22 5c-1.5 1-2 3-2 5h2v9" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  pill: (
    <>
      <rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-35 12 12)" />
      <path d="M9.5 8.3l5 7.4" />
    </>
  ),
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  sofa: <path d="M4 11V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2z" />,
  walk: (
    <>
      <circle cx="13" cy="4.5" r="1.8" />
      <path d="M10 21l2-6-2-3 1-4 3 3 3 1M9 12l-2 3" />
    </>
  ),
  fire: <path d="M12 22a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-3 5-3 8a6 6 0 0 0 6 6z" />,
};

/** Old `I[name]`: a 24x24 line icon (styled by the check-in CSS). */
export function Ic({
  name,
  width,
  height,
  style,
}: {
  name: string;
  width?: number;
  height?: number;
  style?: CSSProperties;
}) {
  return (
    <svg viewBox="0 0 24 24" width={width} height={height} style={style}>
      {PATHS[name] || null}
    </svg>
  );
}

const FACE_COL = [C.c_3fb56f, C.c_8ccf5e, C.c_f2c94c, C.c_f2994a, C.c_e05a47];
const CURVE = [7, 4, 0, -4, -7];

/** Old `face(m)`: mood 0 (great) .. 4 (bad). */
export function Face({ m }: { m: number }) {
  const ink = C.c_1d1d1f;
  const mouth = 'M8.2 15.2 Q12 ' + (15.2 + CURVE[m] * 0.55).toFixed(1) + ' 15.8 15.2';
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill={FACE_COL[m]} />
      <circle cx="8.6" cy="10" r="1.25" fill={ink} />
      <circle cx="15.4" cy="10" r="1.25" fill={ink} />
      <path d={mouth} stroke={ink} strokeWidth="1.7" fill="none" strokeLinecap="round" />
      {m === 0 ? (
        <path d="M5.5 7.6l1.4-.8M18.5 7.6l-1.4-.8" stroke={ink} strokeWidth="1.3" strokeLinecap="round" />
      ) : null}
    </svg>
  );
}

/** Old `dropSvg(c)`: one urine colour swatch. */
export function DropSwatch({ c }: { c: string }) {
  return (
    <svg viewBox="0 0 30 40" aria-hidden="true">
      <path
        d="M15 2C20 10 27 17 27 25.5A12 12 0 0 1 3 25.5C3 17 10 10 15 2z"
        fill={c}
        stroke={C.c_rgba_0_0_0_014}
        strokeWidth="1"
      />
      <ellipse cx="10.5" cy="25" rx="2.6" ry="4.6" fill={C.c_rgba_255_255_255_055} />
    </svg>
  );
}
