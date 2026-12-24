// Volcano to Foundry: the cooling tank. Water rises in the window and turns the glowing steel cold.
import sea from '../../../../assets/worlds/volcano/w1_sea.webp';
import bot from '../../../../assets/worlds/volcano/w2_bot.webp';
import chain from '../../../../assets/worlds/volcano/w2_chain.webp';
import gear from '../../../../assets/worlds/volcano/w2_gear.webp';
import cold from '../../../../assets/worlds/volcano/w2_ingCold.webp';
import warm from '../../../../assets/worlds/volcano/w2_ingWarm.webp';
import puff0 from '../../../../assets/worlds/volcano/w2_puff0.webp';
import puff1 from '../../../../assets/worlds/volcano/w2_puff1.webp';
import rail from '../../../../assets/worlds/volcano/w2_rail.webp';
import tank from '../../../../assets/worlds/volcano/w2_tank.webp';
import { Pic } from '../../stage';
import type { SceneProps } from '../types';

const WAVE = 'M0 9 ' + Array.from({ length: 8 }, () => 'q16.25 -6 32.5 0t32.5 0').join(' ');
const EMBERS = [
  [70, 330, 5, 0],
  [120, 300, 4, 1.4],
  [180, 340, 6, 2.6],
  [250, 310, 4, 0.7],
  [310, 330, 5, 3.3],
  [350, 290, 4, 2],
] as const;

export default function Volcano({ reached }: SceneProps) {
  return (
    <>
      <div className="ww-scene" aria-hidden="true">
        <Pic src={bot} x={0} y={-60} w={390} h={620} />
        <span className="vo-glow" />
        <Pic className="ww-spin" src={gear} x={296} y={64} w={104} h={104} />
        <Pic className="ww-spin back" src={gear} x={346} y={156} w={66} h={66} />
        {EMBERS.map(([x, y, s, d]) => (
          <span
            key={x}
            className="vo-ember"
            style={{ left: x, top: y, width: s, height: s, animationDelay: -d + 's' }}
          />
        ))}
        <span className="vo-dark" />
        <div className="vo-win">
          <div className="vo-water ww-rise">
            <svg className="ww-wave" viewBox="0 0 460 16" width="460" height="16">
              <path d={WAVE + 'V16H0z'} fill="#6fcbd2" />
            </svg>
            <Pic src={sea} x={-30} y={4} w={390} h={430} />
            <svg className="ww-wave fast" viewBox="0 0 460 16" width="460" height="16">
              <path d={WAVE} fill="none" stroke="#e6fbff" strokeWidth="1.6" />
            </svg>
          </div>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="vo-bub" style={{ left: 252 + ((i * 17) % 50), animationDelay: -i * 0.8 + 's' }} />
          ))}
        </div>
        <Pic src={chain} x={305} y={268} w={12} h={109} />
      </div>
      <div className="vo-front" aria-hidden="true">
        {!reached &&
          [puff0, puff1, puff0].map((p, i) => (
            <span key={i} className="vo-puff ww-kick" style={{ left: 266 + i * 18 }}>
              <img src={p} alt="" style={{ animationDelay: -i * 1.3 + 's' }} />
            </span>
          ))}
        <Pic src={tank} x={0} y={350} w={390} h={310} />
        <Pic src={rail} x={0} y={664} w={390} h={30} />
      </div>
      <div className="ww-sink" />
    </>
  );
}

export function Drift({ n }: { n: 1 | 2 }) {
  return (
    <>
      <Pic className="ww-spin" src={gear} x={n === 1 ? 24 : 250} y={6} w={112} h={112} />
      <Pic className="ww-spin back" src={gear} x={n === 1 ? 124 : 196} y={56} w={70} h={70} />
      <div className="ww-hang" style={{ left: n === 1 ? 268 : 60 }}>
        <Pic src={chain} x={16} y={-40} w={12} h={109} />
        <Pic src={n === 1 ? warm : cold} x={0} y={42} w={44} h={88} />
      </div>
      {EMBERS.slice(0, 4).map(([x, , s, d]) => (
        <span
          key={x}
          className="vo-ember"
          style={{ left: x, top: 120, width: s, height: s, animationDelay: -d + 's' }}
        />
      ))}
    </>
  );
}
