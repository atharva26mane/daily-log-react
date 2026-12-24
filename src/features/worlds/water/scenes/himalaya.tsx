// Stars to Rooftop: a kite over the town. Today's water is the string: at the goal the kite is at the top.
import cloudA from '../../../../assets/worlds/himalaya/w1_cloud_a.webp';
import cloudB from '../../../../assets/worlds/himalaya/w1_cloud_b.webp';
import blue from '../../../../assets/worlds/himalaya/w3_flag_blue.webp';
import green from '../../../../assets/worlds/himalaya/w3_flag_green.webp';
import red from '../../../../assets/worlds/himalaya/w3_flag_red.webp';
import white from '../../../../assets/worlds/himalaya/w3_flag_white.webp';
import kite from '../../../../assets/worlds/himalaya/w3_kite.webp';
import sky from '../../../../assets/worlds/himalaya/w3_sky.webp';
import town from '../../../../assets/worlds/himalaya/w3_town.webp';
import vill from '../../../../assets/worlds/himalaya/w3_vill.webp';
import wall from '../../../../assets/worlds/himalaya/w3_wall.webp';
import { Pic } from '../../stage';
import type { SceneProps } from '../types';
import { Weather } from '../Weather';

function Bird({ y, w, d }: { y: number; w: number; d: number }) {
  return (
    <svg
      className="ww-bird"
      viewBox="0 0 30 14"
      width={w}
      height={w * 0.47}
      style={{ top: y, animationDelay: -d + 's' }}
    >
      <path d="M1 3C6 1 11 4 15 9C19 4 24 1 29 3C24 3 19 7 15 12C11 7 6 3 1 3Z" />
    </svg>
  );
}

export default function Himalaya({ m }: SceneProps) {
  return (
    <div className="ww-scene" aria-hidden="true">
      <div className="ww-sky" />
      <span className="ww-sun" />
      <span className="ww-stars" />
      <Pic className="hi-peaks" src={sky} x={0} y={-262} w={390} h={645} />
      <div className="ww-tint-sky">
        <Pic
          className="ww-cloud"
          src={cloudA}
          x={0}
          y={214}
          w={230}
          h={122}
          style={{ animationDuration: '130s', animationDelay: '-46s' }}
        />
        <Pic
          className="ww-cloud"
          src={cloudB}
          x={0}
          y={20}
          w={220}
          h={100}
          style={{ animationDuration: '170s', animationDelay: '-120s', opacity: 0.7 }}
        />
      </div>
      <Bird y={236} w={18} d={6} />
      <Bird y={250} w={14} d={7.6} />
      <Pic className="hi-far" src={kite} x={92} y={300} w={22} h={27} style={{ filter: 'hue-rotate(200deg)' }} />
      <Pic className="hi-far slow" src={kite} x={164} y={268} w={17} h={21} style={{ filter: 'hue-rotate(80deg)' }} />
      <div className="ww-tint">
        <Pic src={town} x={0} y={284} w={390} h={474} />
      </div>
      <svg className="hi-string ww-rise" viewBox="0 0 110 500" width="110" height="500">
        <path vectorEffect="non-scaling-stroke" d="M0 500Q84 300 84 0" />
      </svg>
      <Weather kind={m.weather} h={640} />
      <div className="ww-tint">
        <Pic src={wall} x={0} y={632} w={390} h={210} />
      </div>
      <div className="ww-sink" />
    </div>
  );
}

const FLAGS = [blue, white, red, green, white, blue, red];
export function Drift({ n }: { n: 1 | 2 }) {
  return (
    <>
      <Pic className="hi-land" src={vill} x={0} y={-52} w={390} h={278} />
      <svg className="hi-line" viewBox="0 0 390 60" width="390" height="60">
        <path d="M-6 6Q195 50 396 2" />
      </svg>
      {FLAGS.map((src, i) => {
        const x = 8 + i * 54;
        const t = (x + 26) / 390;
        return (
          <span key={i} className="hi-flag" style={{ left: x, top: 3 + 90 * t * (1 - t) }}>
            <img src={src} alt="" style={{ animationDelay: -((i + n) * 0.17) + 's' }} />
          </span>
        );
      })}
    </>
  );
}
