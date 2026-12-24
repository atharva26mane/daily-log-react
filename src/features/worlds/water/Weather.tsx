// Real weather over the open part of a water scene (`h` px from the top): rain, snow, fog, lightning.
import type { CSSProperties } from 'react';
import type { WorldWeather } from '../types';

export function Weather({ kind, h, top = 0 }: { kind: WorldWeather; h: number; top?: number }) {
  if (!kind || kind === 'cloud') return null;
  const box: CSSProperties = { top, height: h };
  return (
    <div className={'ww-wx ww-wx-' + kind} style={box} aria-hidden="true">
      <i />
      {kind !== 'fog' && <i className="b" />}
      {kind === 'storm' && <b />}
    </div>
  );
}
