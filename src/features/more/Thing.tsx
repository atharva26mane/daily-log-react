// One thing of the world: a picture, or a moving row of pictures.
import type { CSSProperties } from 'react';
import type { WorldId } from '../../lib/settings/look';
import { THINGS, VIEW, type PlaceId } from './art';

export function Sprite({ src, w, h, n = 1, className }: { src: string; w: number; h: number; n?: number; className?: string }) {
  if (n === 1) return <img className={'mrw-img ' + (className || '')} src={src} alt="" draggable={false} style={{ width: w, height: h }} />;
  return (
    <span
      className={'mrw-img mrw-sprite ' + (className || '')}
      style={
        {
          width: w,
          height: h,
          backgroundImage: 'url("' + src + '")',
          backgroundSize: w * n + 'px ' + h + 'px',
          '--mrw-end': -w * n + 'px',
          animationTimingFunction: 'steps(' + n + ')',
          animationDuration: n * 0.11 + 's',
        } as CSSProperties
      }
    />
  );
}

/** Polaroids of the world for Snippets, `unseen` of them fresh; its own thing for every other place. */
export function PlaceThing({ world, id }: { world: WorldId; id: PlaceId }) {
  if (id === 'snippets')
    return (
      <span className="mrw-pols">
        {[0, 1, 2].map((i) => (
          <i key={i}>
            <b style={{ backgroundImage: 'url("' + VIEW[world] + '")' }} />
          </i>
        ))}
      </span>
    );
  const [src, w, h, n, move] = THINGS[world][id];
  return (
    <span className={'mrw-mv' + (move ? ' mrw-' + move : '')} data-thing={id}>
      <Sprite src={src} w={w} h={h} n={n} />
    </span>
  );
}
