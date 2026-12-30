// Where today's notes collect: every theme writes the day in its own shape.
import type { ReactNode } from 'react';
import type { WorldId } from '../../../lib/settings/look';
import ingot from '../../../assets/worlds/volcano/w2_ingHot.webp';
import leaf from '../../../assets/worlds/forest/w1_leafA.webp';

/** How many notes each shape holds; older ones move off and come back during "Play my day". */
export const ROOM: Record<WorldId | 'classic', number> = {
  classic: 33,
  forest: 30,
  volcano: 40,
  himalaya: 30,
  ocean: 36,
  monsoon: 14,
};

export interface Note {
  id: string;
  mark: number;
}

function place(world: WorldId | null, i: number, mark: number): [number, number] {
  switch (world) {
    case 'forest': {
      // perched along three sagging branches
      const col = i % 10;
      return [30 + col * 29, 80 + Math.floor(i / 10) * 66 + Math.sin((col / 9) * Math.PI) * 12];
    }
    case 'volcano':
      // ingots stacked like bricks, from the floor up
      return [27 + (i % 8) * 37 + (Math.floor(i / 8) % 2) * 9, 214 - Math.floor(i / 8) * 38];
    case 'himalaya': {
      const col = i % 10;
      return [28 + col * 29.3, 52 + Math.floor(i / 10) * 66 + Math.sin((col / 9) * Math.PI) * 24];
    }
    case 'ocean': {
      // a shell spiral growing outward
      const a = 1.6 + Math.sqrt(i + 0.6) * 2.35;
      const r = 16 + i * 2.75;
      return [160 + Math.cos(a) * r * 1.22, 118 + Math.sin(a) * r * 0.86];
    }
    default:
      return [28 + (i % 11) * 27, Math.floor(i / 11) * 78 + 40 + mark * 9];
  }
}

function lines(world: WorldId | null): ReactNode {
  const rows = [0, 1, 2];
  if (world === 'forest')
    return rows.map((r) => (
      <path key={r} className="tn-branch" d={`M8 ${88 + r * 66} Q160 ${114 + r * 66} 312 ${88 + r * 66}`} />
    ));
  if (world === 'himalaya')
    return rows.map((r) => (
      <path key={r} className="tn-string" d={`M10 ${44 + r * 66} Q160 ${94 + r * 66} 312 ${44 + r * 66}`} />
    ));
  if (world === 'volcano') return <path className="tn-floor" d="M6 232 H314" />;
  if (world === 'ocean') {
    const d = Array.from({ length: 36 }, (_, i) => place('ocean', i, 0));
    return <path className="tn-current" d={'M' + d.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join(' L')} />;
  }
  return rows.flatMap((r) =>
    [0, 1, 2, 3, 4].map((l) => <path key={r + '-' + l} className="tn-stave" d={`M10 ${r * 78 + 31 + l * 9} H310`} />),
  );
}

function shape(world: WorldId | null): ReactNode {
  switch (world) {
    case 'forest':
      // a small bird with a leaf for its tail
      return (
        <>
          <image href={leaf} x="-19" y="-13" width="17" height="17" />
          <ellipse className="tn-fill" cx="0" cy="-8" rx="10" ry="9" />
          <circle className="tn-fill" cx="6" cy="-16" r="6" />
          <path className="tn-beak" d="M11 -17 L17 -15 L11 -13 Z" />
          <circle className="tn-eye" cx="8" cy="-17" r="1.4" />
        </>
      );
    case 'volcano':
      return (
        <>
          <rect className="tn-fill" x="-17" y="-6" width="34" height="30" rx="4" />
          <image href={ingot} x="-9" y="-9" width="18" height="36" opacity="0.55" />
        </>
      );
    case 'himalaya':
      return (
        <>
          <path className="tn-fill" d="M-11 0 H11 L10 30 L4 26 L0 31 L-5 26 L-11 30 Z" />
          <path className="tn-print" d="M-5 9 H5 M-5 15 H5" />
        </>
      );
    case 'ocean':
      return (
        <>
          <circle className="tn-fill" r="9.5" />
          <circle className="tn-glint" cx="-3" cy="-3.5" r="2.6" />
        </>
      );
    default:
      return (
        <>
          <path className="tn-stem" d="M7 0 V-27" />
          <ellipse className="tn-fill" rx="8" ry="6" transform="rotate(-18)" />
        </>
      );
  }
}

/** Every shape but monsoon, which writes in lanes beside its roofs (see Lane). */
export function Notes({
  world,
  notes,
  at,
  label,
}: {
  world: WorldId | null;
  notes: Note[];
  at: number;
  label: string;
}) {
  return (
    <svg className="tn-notes" viewBox="0 0 320 250" role="img" aria-label={label}>
      {lines(world)}
      {notes.map((n, i) => {
        const [x, y] = place(world, i, n.mark);
        return (
          <g key={n.id} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
            <g className={'tn-note tn-m' + n.mark + (i === at ? ' tn-on' : '')}>
              <g className="tn-idle" style={{ animationDelay: `${-(i % 7) * 0.45}s` }}>
                {shape(world)}
              </g>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** Monsoon: one window-pane lane per mark; a drop sits in the column of its turn in the day. */
export function Lane({ mark, notes, at }: { mark: number; notes: Note[]; at: number }) {
  return (
    <svg className="tn-lane" viewBox="0 0 196 56" preserveAspectRatio="none" aria-hidden="true">
      <path className="tn-wire" d="M0 40 H196" />
      {notes.map((n, i) =>
        n.mark !== mark ? null : (
          <g key={n.id} transform={`translate(${7 + i * 14} 38)`}>
            <g className={'tn-note tn-m' + mark + (i === at ? ' tn-on' : '')}>
              <path className="tn-fill" d="M0 -17 C3 -10 6 -7 6 -3 A6 6 0 0 1 -6 -3 C-6 -7 -3 -10 0 -17 Z" />
              <circle className="tn-glint" cx="-2" cy="-4" r="1.6" />
            </g>
          </g>
        ),
      )}
    </svg>
  );
}
