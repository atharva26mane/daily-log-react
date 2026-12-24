// Small moving things of the ocean: film-strip creatures (one picture, frames side by side, moved by transform only),
// bubbles, and the scenery helpers every zone uses.
import type { CSSProperties } from 'react';
import fish0 from '../../../assets/worlds/ocean/w4_fish0.webp';
import fish1 from '../../../assets/worlds/ocean/w4_fish1.webp';
import fish2 from '../../../assets/worlds/ocean/w4_fish2.webp';
import fish3 from '../../../assets/worlds/ocean/w4_fish3.webp';
import turtle from '../../../assets/worlds/ocean/w4_turtle.webp';
import whale from '../../../assets/worlds/ocean/w4_whale.webp';
import jelly from '../../../assets/worlds/ocean/w4_jelly.webp';
import angler from '../../../assets/worlds/ocean/w4_angler.webp';
import sub from '../../../assets/worlds/ocean/w4_sub.webp';

type Vars = CSSProperties & Record<`--${string}`, string | number>;

/** picture, frames, width / height of one frame, seconds of one round */
const FILMS = {
  fish0: [fish0, 8, 66 / 42, 0.62],
  fish1: [fish1, 8, 66 / 42, 0.62],
  fish2: [fish2, 8, 66 / 42, 0.62],
  fish3: [fish3, 8, 66 / 42, 0.62],
  turtle: [turtle, 12, 150 / 115, 1.9],
  whale: [whale, 12, 320 / 154, 5.2],
  jelly: [jelly, 10, 80 / 126, 2],
  angler: [angler, 6, 120 / 102, 1.3],
  sub: [sub, 4, 140 / 110, 0.34],
} as const;
export type FilmName = keyof typeof FILMS;

export function Film({ name, w, x, y, flip, wait = 0 }: FilmProps) {
  const [src, n, ratio, dur] = FILMS[name];
  const box: CSSProperties = { width: w, height: w / ratio };
  if (x !== undefined || y !== undefined) Object.assign(box, { position: 'absolute', left: x || 0, top: y || 0 });
  return (
    <span className="oc-film" style={flip ? { ...box, transform: 'scaleX(-1)' } : box} aria-hidden="true">
      <img
        src={src}
        alt=""
        draggable={false}
        decoding="async"
        style={{ width: w * n, animation: `oc-film ${dur}s steps(${n}) ${-wait}s infinite` }}
      />
    </span>
  );
}
interface FilmProps {
  name: FilmName;
  w: number;
  x?: number;
  y?: number;
  flip?: boolean;
  /** seconds already played, so a school does not beat as one */
  wait?: number;
}

/** [left, size, seconds, seconds already gone] */
export type BubbleSpec = readonly [number, number, number, number];
/** Bubbles that rise `rise` px from `bottom` of the box they are in. */
export function Bubbles({ list, rise, bottom = 0 }: { list: readonly BubbleSpec[]; rise: number; bottom?: number }) {
  return (
    <span className="oc-bubbles" style={{ bottom }} aria-hidden="true">
      {list.map(([x, w, d, gone]) => (
        <i
          key={x}
          style={
            {
              left: x,
              width: w,
              height: w,
              '--y': -rise + 'px',
              animationDuration: d + 's',
              animationDelay: -gone + 's',
            } as Vars
          }
        />
      ))}
    </span>
  );
}

/** Two strands of rope, one twist: used for the bend under the boat and for the straight part. */
export function RopeStroke({ d }: { d?: string }) {
  const line = (stroke: string, width: number, dash?: string) =>
    d ? (
      <path d={d} stroke={stroke} strokeWidth={width} strokeDasharray={dash} />
    ) : (
      <line x1="4" y1="0" x2="4" y2="100%" stroke={stroke} strokeWidth={width} strokeDasharray={dash} />
    );
  return (
    <g fill="none">
      {line('#7a5b36', 7)}
      {line('#e2c591', 5)}
      {line('#a37f4e', 5, '2.2 4.6')}
    </g>
  );
}
