// Small things every zone of the volcano uses: embers, the picture sets that change with the light, the lava overlay.
import type { CSSProperties } from 'react';
import flow from '../../../assets/worlds/volcano/w2_flow.webp';
import puff0 from '../../../assets/worlds/volcano/w2_puff0.webp';
import puff1 from '../../../assets/worlds/volcano/w2_puff1.webp';
import puff2 from '../../../assets/worlds/volcano/w2_puff2.webp';
import puff0Day from '../../../assets/worlds/volcano/w2_puff0Day.webp';
import puff1Day from '../../../assets/worlds/volcano/w2_puff1Day.webp';
import puff2Day from '../../../assets/worlds/volcano/w2_puff2Day.webp';
import puff0Night from '../../../assets/worlds/volcano/w2_puff0Night.webp';
import puff1Night from '../../../assets/worlds/volcano/w2_puff1Night.webp';
import puff2Night from '../../../assets/worlds/volcano/w2_puff2Night.webp';
import type { WorldModel } from '../types';

export type Vars = CSSProperties & Record<`--${string}`, string | number>;

export const ASH = [puff0Day, puff1Day, puff2Day] as const;
const GLOW = [puff0, puff1, puff2] as const;
const DARK = [puff0Night, puff1Night, puff2Night] as const;
/** Smoke in the light of the hour: grey by day and in bad weather, warm at dawn and dusk, dark at night. */
export function smoke(m: WorldModel): readonly string[] {
  if (m.part === 'night' || (m.part === 'dusk' && m.weather)) return DARK;
  return m.part === 'day' || m.weather ? ASH : GLOW;
}

/** [left, top, size, drift x, rise, seconds, seconds already gone] */
export type Ember = readonly [number, number, number, number, number, number, number];
export function Embers({ list }: { list: readonly Ember[] }) {
  return (
    <span className="vo-embers" aria-hidden="true">
      {list.map(([x, y, w, dx, up, d, gone]) => (
        <i
          key={x + ':' + y}
          style={
            {
              left: x,
              top: y,
              width: w,
              height: w,
              '--x': dx + 'px',
              '--y': -up + 'px',
              animationDuration: d + 's',
              animationDelay: -gone + 's',
            } as Vars
          }
        />
      ))}
    </span>
  );
}

/** Bright streaks that run down inside the lava of the picture below (the mask is the shape of the lava). */
export function LavaFlow({ mask, className = '' }: { mask: string; className?: string }) {
  return (
    <span className={'vo-lava ' + className} style={{ maskImage: `url(${mask})` }} aria-hidden="true">
      <span>
        <i style={{ backgroundImage: `url(${flow})` }} />
      </span>
    </span>
  );
}
