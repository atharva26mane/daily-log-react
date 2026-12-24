// Ocean Depth: the submarine dives with today's water, from the boat to the treasure on the sea floor.
import boat from '../../../../assets/worlds/ocean/w4_boat.webp';
import cloudA from '../../../../assets/worlds/ocean/w1_cloud_a.webp';
import cloudC from '../../../../assets/worlds/ocean/w1_cloud_c.webp';
import chestOpen from '../../../../assets/worlds/ocean/w4_chestOpen.webp';
import chestShut from '../../../../assets/worlds/ocean/w4_chestShut.webp';
import coralA from '../../../../assets/worlds/ocean/w4_coralA.webp';
import coralB from '../../../../assets/worlds/ocean/w4_coralB.webp';
import edgeA from '../../../../assets/worlds/ocean/w4_edgeA.webp';
import edgeB from '../../../../assets/worlds/ocean/w4_edgeB.webp';
import floor from '../../../../assets/worlds/ocean/w4_floor.webp';
import kelpA from '../../../../assets/worlds/ocean/w4_kelpA.webp';
import kelpB from '../../../../assets/worlds/ocean/w4_kelpB.webp';
import top from '../../../../assets/worlds/ocean/w4_top.webp';
import { Bubbles, Film, type BubbleSpec } from '../../ocean/art';
import '../../ocean/ocean.css';
import { Pic } from '../../stage';
import type { SceneProps } from '../types';
import { Weather } from '../Weather';

const UP: readonly BubbleSpec[] = [
  [96, 5, 9, 3],
  [180, 4, 12, 6],
  [312, 6, 10, 9],
  [366, 4, 8, 2],
];
/** surface and treasure, design px */
const D0 = 282;
const D1 = 590;
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

export default function Ocean({ m, f, reached }: SceneProps) {
  return (
    <div className="ww-scene" aria-hidden="true">
      <div className="ww-sky" />
      <span className="ww-sun" />
      <span className="ww-stars" />
      <div className="ww-tint-sky">
        <Pic
          className="ww-cloud"
          src={cloudA}
          x={0}
          y={70}
          w={220}
          h={117}
          style={{ animationDuration: '130s', animationDelay: '-96s' }}
        />
        <Pic
          className="ww-cloud"
          src={cloudC}
          x={0}
          y={18}
          w={200}
          h={84}
          style={{ animationDuration: '100s', animationDelay: '-88s' }}
        />
      </div>
      <Weather kind={m.weather} h={240} />
      <div className="oc-col" />
      <div className="ww-tint">
        <Pic src={top} x={0} y={198} w={390} h={75} />
        <Pic className="oc-edge back" src={edgeB} x={0} y={243} w={1040} h={85} style={{ objectFit: 'cover' }} />
        <Pic className="oc-boat2" src={boat} x={226} y={146} w={140} h={127} />
        <Pic className="oc-edge" src={edgeA} x={0} y={251} w={1040} h={85} />
      </div>
      <span className="oc-ray2" style={{ left: 210 }} />
      <span className="oc-ray2" style={{ left: 300, animationDelay: '-3s' }} />
      <svg
        className="oc-scale"
        viewBox={`0 0 90 ${D1 - D0 + 20}`}
        width="90"
        height={D1 - D0 + 20}
        style={{ top: D0 - 1 }}
      >
        <path
          d={
            `M2 1V${D1 - D0 + 1}` +
            Array.from({ length: 21 }, (_, i) => `M2 ${1 + (i * (D1 - D0)) / 20}h${i % 5 ? 7 : 14}`).join('')
          }
        />
        {[0.25, 0.5, 0.75, 1].map((k) => (
          <text key={k} x="22" y={(D1 - D0) * k + 6}>
            {fmt(m.water.goal * k)}
          </text>
        ))}
      </svg>
      {(
        [
          [0.25, 'turtle', 84],
          [0.5, 'jelly', 46],
          [0.75, 'angler', 78],
        ] as const
      ).map(([k, name, w]) => (
        <span
          key={name}
          className={'oc-life' + (f >= k ? ' on' : '')}
          style={{ left: 96, top: D0 + (D1 - D0) * k - 34 }}
        >
          <span className="ww-hov">
            <Film name={name} w={w} />
          </span>
        </span>
      ))}
      <div className="oc-school">
        <Film name="fish3" w={30} x={0} y={6} />
        <Film name="fish1" w={26} x={34} y={20} wait={0.2} />
        <Film name="fish3" w={28} x={36} y={-8} wait={0.4} />
      </div>
      <Pic src={floor} x={0} y={502} w={390} h={340} />
      <Pic className="ww-sway" src={kelpA} x={348} y={560} w={56} h={194} t={370} a={5} />
      <Pic className="ww-sway slow" src={kelpB} x={-24} y={590} w={48} h={166} t={0} a={5} />
      {reached && <span className="oc-gold" />}
      <Pic src={reached ? chestOpen : chestShut} x={92} y={D1 - 46} w={92} h={80} />
      <Bubbles list={UP} rise={330} bottom={150} />
      <div className="ww-sink" />
    </div>
  );
}

export function Drift({ n }: { n: 1 | 2 }) {
  return n === 1 ? (
    <>
      <div className="oc-pass">
        <Film name="turtle" w={110} x={0} y={16} />
        <Film name="fish0" w={42} x={-70} y={20} />
        <Film name="fish2" w={38} x={-104} y={52} wait={0.3} />
        <Film name="fish0" w={36} x={-54} y={74} wait={0.5} />
      </div>
      <Bubbles list={UP} rise={110} bottom={0} />
    </>
  ) : (
    <>
      <Pic className="ww-sway" src={coralA} x={10} y={44} w={130} h={88} t={60} a={2} />
      <Pic className="ww-sway slow" src={coralB} x={246} y={44} w={126} h={87} t={300} a={2} />
      <span className="ww-hov" style={{ position: 'absolute', left: 164, top: 0 }}>
        <Film name="jelly" w={62} />
      </span>
    </>
  );
}
