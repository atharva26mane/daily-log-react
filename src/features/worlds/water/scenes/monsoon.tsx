// Monsoon Ghats: the dam between green hills. Every ml rains into it; at the goal the gates lift.
import mistA from '../../../../assets/worlds/monsoon/w1_mistA.webp';
import mistB from '../../../../assets/worlds/monsoon/w1_mistB.webp';
import sea from '../../../../assets/worlds/monsoon/w1_sea.webp';
import boat from '../../../../assets/worlds/monsoon/w5_boat.webp';
import dam from '../../../../assets/worlds/monsoon/w5_dam.webp';
import fall from '../../../../assets/worlds/monsoon/w5_fall.webp';
import gate from '../../../../assets/worlds/monsoon/w5_gate.webp';
import grass from '../../../../assets/worlds/monsoon/w5_grass.webp';
import hills from '../../../../assets/worlds/monsoon/w5_hills.webp';
import palmA from '../../../../assets/worlds/monsoon/w5_palmA.webp';
import palmB from '../../../../assets/worlds/monsoon/w5_palmB.webp';
import st0 from '../../../../assets/worlds/monsoon/w5_st0.webp';
import st1 from '../../../../assets/worlds/monsoon/w5_st1.webp';
import { Pic } from '../../stage';
import type { SceneProps } from '../types';
import { Weather } from '../Weather';

const WAVE = 'M0 9 ' + Array.from({ length: 9 }, () => 'q16.25 -7 32.5 0t32.5 0').join(' ');
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');
/** The mark of the full goal and the empty dam, design px. */
const TOP = 436;
const LOW = 690;

export default function Monsoon({ m }: SceneProps) {
  return (
    <div className="ww-scene" aria-hidden="true">
      <div className="ww-sky" />
      <span className="ww-sun" />
      <span className="ww-stars" />
      <div className="ww-tint-sky mo-clouds">
        <Pic
          className="ww-cloud"
          src={st0}
          x={0}
          y={-30}
          w={460}
          h={175}
          style={{ animationDuration: '170s', animationDelay: '-88s' }}
        />
        <Pic
          className="ww-cloud"
          src={st1}
          x={0}
          y={70}
          w={380}
          h={143}
          style={{ animationDuration: '130s', animationDelay: '-36s' }}
        />
      </div>
      <div className="ww-tint">
        <Pic src={hills} x={0} y={92} w={390} h={380} style={{ transform: 'scaleX(-1)' }} />
        {(
          [
            [262, 246, 14],
            [140, 200, 9],
            [336, 160, 8],
          ] as const
        ).map(([x, y, w]) => (
          <span key={x} className="mo-fall" style={{ left: x, top: y, width: w, height: w * 6 }}>
            <img src={fall} alt="" />
          </span>
        ))}
      </div>
      <Pic className="ww-mist" src={mistA} x={-110} y={210} w={660} h={130} />
      <div className="ww-tint">
        <Pic className="ww-palm" src={palmB} x={302} y={146} w={140} h={207} t={350} a={5} />
        <Pic className="ww-palm slow" src={palmA} x={-92} y={214} w={130} h={190} t={10} a={5} />
        <div className="mo-gates ww-rise">
          {[0, 1, 2, 3, 4].map((i) => (
            <Pic key={i} src={gate} x={58 + i * 59} y={0} w={40} h={48} />
          ))}
        </div>
        <Pic src={dam} x={0} y={340} w={390} h={410} />
      </div>
      <div className="mo-marks">
        {[0.25, 0.5, 0.75, 1].map((k) => (
          <span key={k} style={{ top: LOW - (LOW - TOP) * k - 9 }}>
            {fmt(m.water.goal * k)}
          </span>
        ))}
      </div>
      <div className="mo-water ww-rise">
        <svg className="ww-wave slow" viewBox="0 0 520 16" width="520" height="16">
          <path d={WAVE + 'V16H0z'} fill="#5f9d92" />
        </svg>
        <span className="mo-deep" />
        <Pic className="mo-sea" src={sea} x={-20} y={2} w={430} h={470} />
        <svg className="ww-wave" viewBox="0 0 520 16" width="520" height="16">
          <path d={WAVE} fill="none" stroke="#e9fbf6" strokeWidth="1.8" />
        </svg>
      </div>
      <span className="ww-shower">
        <i />
      </span>
      <Weather kind={m.weather} h={760} />
      <Pic className="ww-mist slow" src={mistB} x={-90} y={318} w={640} h={100} />
      <Pic className="mo-grass" src={grass} x={-10} y={702} w={410} h={68} />
      <div className="ww-sink" />
    </div>
  );
}

export function Drift({ n }: { n: 1 | 2 }) {
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className="mo-ring"
          style={{ left: 20 + i * 74, top: 30 + ((i * 37) % 70), animationDelay: -i * 0.5 + 's' }}
        />
      ))}
      <Pic className="mo-boat" src={boat} x={n === 1 ? 44 : 240} y={30} w={84} h={69} />
      <Pic className="mo-boat slow" src={boat} x={n === 1 ? 250 : 70} y={48} w={64} h={53} />
      <Pic src={grass} x={-10} y={86} w={410} h={60} />
    </>
  );
}
