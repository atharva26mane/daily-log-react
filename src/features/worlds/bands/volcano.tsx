// Volcano band: 'wide' = the smoking top, 'water' = the lava bend on the slope, 'deep' = under the ground.
import type { CSSProperties } from 'react';
import mid from '../../../assets/worlds/volcano/w2_mid.webp';
import pineA from '../../../assets/worlds/volcano/w2_pineA.webp';
import pineB from '../../../assets/worlds/volcano/w2_pineB.webp';
import puff0 from '../../../assets/worlds/volcano/w2_puff0.webp';
import puff1 from '../../../assets/worlds/volcano/w2_puff1.webp';
import puff2 from '../../../assets/worlds/volcano/w2_puff2.webp';
import top from '../../../assets/worlds/volcano/w2_top.webp';
import { B, Light, P, Stars, Tree, Weather, type BandArtProps } from './shared';

const PUFFS = [puff0, puff1, puff2, puff0, puff1];
const EMBERS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  // x, y, size, drift to x, seconds
  [4, 4, 3, -26, 4.2],
  [14, 0, 2, 34, 5.6],
  [22, 8, 4, 50, 6.4],
  [30, 2, 3, 18, 3.6],
  [10, 10, 2, -10, 6.9],
  [26, 6, 3, 58, 4.9],
];

function Embers({ x, y }: { x: number; y: number }) {
  return (
    <>
      {EMBERS.map(([dx, dy, w, to, s]) => (
        <B
          key={dx}
          x={x + dx}
          y={y + dy}
          w={w}
          h={w}
          className="wband-ember"
          anim={`wb-ember ${s}s linear -${s / 2}s infinite`}
          style={{ '--x': to + 'px' } as CSSProperties}
        />
      ))}
    </>
  );
}

export default function VolcanoBand({ part, weather, view }: BandArtProps) {
  if (view === 'deep')
    return (
      <>
        <P src={mid} x={0} y={-138} w={390} h={1123} />
        <B x={170} y={-60} w={230} h={260} className="wband-lavaglow" />
        <Embers x={196} y={150} />
        <Embers x={300} y={116} />
      </>
    );
  const t = view === 'wide' ? 40 : -196;
  return (
    <>
      <Stars show={part !== 'day' && !weather} />
      {!weather && <Light part={part} x={66} y={66} />}
      {view === 'wide' && (
        <>
          <B x={110} y={-50} w={220} h={200} className="wband-lavaglow" />
          {PUFFS.map((p, i) => (
            <P
              key={i}
              src={p}
              x={165}
              y={t - 34}
              w={96}
              h={86}
              anim={`wb-smoke 13s linear -${(i * 2.6).toFixed(1)}s infinite`}
            />
          ))}
        </>
      )}
      <P src={top} x={0} y={t} w={390} h={500} />
      <B x={-10} y={-200} w={410} h={420} className="wband-tint" />
      {view === 'wide' ? (
        <>
          <Tree src={pineB} x={342} y={214} h={104} ratio={290 / 700} s={7.2} />
          <Tree src={pineA} x={4} y={214} h={158} ratio={330 / 700} s={8} />
          <Tree src={pineB} x={386} y={214} h={172} ratio={290 / 700} s={8.6} />
          <Embers x={198} y={t + 14} />
        </>
      ) : (
        <>
          <B x={100} y={40} w={240} h={170} className="wband-lavaglow" />
          <Tree src={pineA} x={30} y={214} h={150} ratio={330 / 700} s={8} />
          <Tree src={pineB} x={364} y={214} h={136} ratio={290 / 700} s={7.4} />
          <Embers x={196} y={130} />
        </>
      )}
      <Weather weather={weather} />
    </>
  );
}
