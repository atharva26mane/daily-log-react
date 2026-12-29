// Your forest in the living worlds: every goal day is one of the world's own plants (pines, palms, kelp), on the
// world's own ground. Same cells, taps and labels as the drawing of the previous design.
import type { WorldId } from '../../lib/settings/look';
import { FOREST_ARIA, FOREST_LEGEND, type DayKindName, type ForestCell } from '../../lib/forest/forest';
import fA from '../../assets/worlds/forest/w1_nearA.webp';
import fB from '../../assets/worlds/forest/w1_nearB.webp';
import fC from '../../assets/worlds/forest/w1_nearC.webp';
import vA from '../../assets/worlds/volcano/w2_pineA.webp';
import vB from '../../assets/worlds/volcano/w2_pineB.webp';
import oA from '../../assets/worlds/ocean/w4_kelpA.webp';
import oB from '../../assets/worlds/ocean/w4_kelpB.webp';
import oC from '../../assets/worlds/ocean/w4_fan.webp';
import mA from '../../assets/worlds/monsoon/w5_palmA.webp';
import mB from '../../assets/worlds/monsoon/w5_palmB.webp';

/** [picture, width, height] of a full-grown plant; the ground stands at 0,0. */
type Plant = readonly [string, number, number];
const PLANTS: Record<WorldId, readonly Plant[]> = {
  forest: [
    [fA, 28, 58],
    [fB, 23, 58],
    [fC, 31, 58],
  ],
  volcano: [
    [vA, 28, 58],
    [vB, 24, 58],
  ],
  himalaya: [
    [fA, 28, 58],
    [fB, 23, 58],
  ],
  ocean: [
    [oA, 16, 56],
    [oB, 16, 56],
    [oC, 42, 41],
  ],
  monsoon: [
    [mA, 38, 56],
    [mB, 38, 56],
  ],
};
/** sky top, sky low, far ground, near ground, mark on the ground, earth of a dry day */
const PAINT: Record<WorldId, readonly [string, string, string, string, string, string]> = {
  forest: ['#8cc3dc', '#dff0e6', '#8db565', '#5d8f45', '#f7ffe6', '#b98a55'],
  volcano: ['#2d2440', '#d97a4a', '#5a4433', '#3a2b24', '#ffc79a', '#8b4a2c'],
  himalaya: ['#5c9fd6', '#d9ecf6', '#86a86a', '#5a8350', '#fffbe4', '#a88457'],
  ocean: ['#2aa3c9', '#0f7ca6', '#d5c38f', '#b39f6b', '#063650', '#8d7a4c'],
  monsoon: ['#8aa3a8', '#cfdcd8', '#5da05a', '#357c45', '#f3ffe9', '#8a5a35'],
};

function plant(world: WorldId, kind: DayKindName, seed: number, p: number) {
  const list = PLANTS[world];
  const [src, w, h] = list[Math.floor(seed * 97) % list.length];
  const [, , , , mark, earth] = PAINT[world];
  const pic = (s: number, faded?: boolean) => (
    <image href={src} x={(-w * s) / 2} y={-h * s + 2} width={w * s} height={h * s} opacity={faded ? 0.8 : 1} />
  );
  const ring = (o: number) => (
    <ellipse cy="1" rx="13" ry="3.6" fill="none" stroke={mark} strokeWidth="1.5" strokeDasharray="3 3" opacity={o} />
  );
  if (kind === 'tree') return pic(0.95 + seed * 0.2);
  if (kind === 'young') return pic(0.52);
  if (kind === 'grow')
    return (
      <>
        {ring(0.95)}
        {pic(0.2 + 0.7 * p)}
      </>
    );
  if (kind === 'dry')
    return (
      <>
        <ellipse cy="1" rx="11" ry="3.4" fill={earth} opacity="0.85" />
        <path d="M0 1L0-8M0-4L-4-8M0-6L3-10" stroke={earth} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </>
    );
  if (kind === 'future') return ring(0.45);
  return <circle r="1.3" fill={mark} opacity="0.35" />;
}

export function WorldForest({
  world,
  cells,
  selKey,
  onPick,
}: {
  world: WorldId;
  cells: readonly ForestCell[];
  selKey: string;
  onPick: (key: string) => void;
}) {
  const [s0, s1, far, near, mark] = PAINT[world];
  return (
    <svg className="fr-svg" viewBox="0 0 360 310" aria-label={FOREST_ARIA}>
      <defs>
        <linearGradient id="fw-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s0} />
          <stop offset="1" stopColor={s1} />
        </linearGradient>
        <linearGradient id="fw-land" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={far} />
          <stop offset="1" stopColor={near} />
        </linearGradient>
      </defs>
      <rect width="360" height="110" fill="url(#fw-sky)" />
      <path d="M0 74C38 40 66 52 98 62C134 30 176 26 214 60C250 38 300 34 360 68V120H0Z" fill={far} opacity="0.5" />
      <path d="M0 78C70 60 150 66 200 62C260 58 320 66 360 74V310H0Z" fill="url(#fw-land)" />
      {cells.map((c) => (
        <g
          key={c.key}
          className={'fr-c' + (c.key === selKey ? ' sel' : '') + (c.kind.today ? ' today' : '')}
          data-k={c.key}
          transform={'translate(' + c.x.toFixed(1) + ' ' + c.y.toFixed(1) + ') scale(' + c.scale.toFixed(3) + ')'}
          role="button"
          aria-label={c.label}
          tabIndex={0}
          aria-pressed={c.key === selKey}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            onPick(c.key);
          }}
          onClick={() => onPick(c.key)}
        >
          <rect x="-24" y="-40" width="48" height="50" fill="transparent" />
          {c.key === selKey && (
            <ellipse cy="1" rx="18" ry="5.4" fill={mark} fillOpacity="0.3" stroke={mark} strokeWidth="2.2" />
          )}
          {plant(world, c.kind.k, c.seed, c.kind.p || 0)}
        </g>
      ))}
    </svg>
  );
}

export function WorldLegend({ world }: { world: WorldId }) {
  return (
    <div className="fr-legend">
      {(['tree', 'young', 'dry'] as const).map((k, i) => (
        <span key={k}>
          <svg viewBox="-20 -60 40 66" aria-hidden="true">
            {plant(world, k, 0.2, 1)}
          </svg>
          {FOREST_LEGEND[i]}
        </span>
      ))}
    </div>
  );
}
