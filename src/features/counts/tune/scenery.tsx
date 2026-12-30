// The moving backdrop behind the notes. Transform and opacity only; all of it rests under reduced motion (tune.css).
import type { CSSProperties } from 'react';
import type { WorldId } from '../../../lib/settings/look';
import cloud from '../../../assets/worlds/forest/w1_cloud_a.webp';
import pine from '../../../assets/worlds/forest/w1_nearA.webp';
import pineFar from '../../../assets/worlds/forest/w1_midA.webp';
import leafA from '../../../assets/worlds/forest/w1_leafA.webp';
import leafB from '../../../assets/worlds/forest/w1_leafB.webp';
import peak from '../../../assets/worlds/volcano/w2_top.webp';
import puff from '../../../assets/worlds/volcano/w2_puff0.webp';
import gear from '../../../assets/worlds/volcano/w2_gear.webp';
import snow from '../../../assets/worlds/himalaya/w3_sky.webp';
import kite from '../../../assets/worlds/himalaya/w3_kite.webp';
import kelp from '../../../assets/worlds/ocean/w4_kelpA.webp';
import coral from '../../../assets/worlds/ocean/w4_coralA.webp';
import fishA from '../../../assets/worlds/ocean/w4_fish0.webp';
import fishB from '../../../assets/worlds/ocean/w4_fish1.webp';
import hills from '../../../assets/worlds/monsoon/w5_hills.webp';
import train from '../../../assets/worlds/monsoon/w5_train.webp';
import palm from '../../../assets/worlds/monsoon/w5_palmA.webp';
import rainCloud from '../../../assets/worlds/monsoon/w5_cb0.webp';

const Pic = ({ src, c, style }: { src: string; c: string; style?: CSSProperties }) => (
  <img className={c} src={src} alt="" draggable={false} style={style} />
);
const many = (n: number, c: string, step: number) =>
  Array.from({ length: n }, (_, i) => (
    <i key={i} className={c} style={{ left: `${(i * 61 + 7) % 100}%`, animationDelay: `${-i * step}s` }} />
  ));

export function Scenery({ world }: { world: WorldId | null }) {
  return (
    <div className="tn-scene" aria-hidden="true">
      {world === 'forest' && (
        <>
          <Pic src={cloud} c="tn-cloud" />
          <Pic src={pineFar} c="tn-sway tn-pine1" />
          <Pic src={pineFar} c="tn-sway tn-pine2" />
          <Pic src={pine} c="tn-sway tn-pine3" />
          <Pic src={pine} c="tn-sway tn-pine4" />
          {[leafA, leafB, leafA, leafB].map((s, i) => (
            <Pic key={i} src={s} c="tn-leaf" style={{ left: `${12 + i * 23}%`, animationDelay: `${-i * 2.3}s` }} />
          ))}
        </>
      )}
      {world === 'volcano' && (
        <>
          <Pic src={peak} c="tn-peak" />
          {[0, 1, 2].map((i) => (
            <Pic key={i} src={puff} c="tn-puff" style={{ animationDelay: `${-i * 2.6}s` }} />
          ))}
          <Pic src={gear} c="tn-gear" />
          <i className="tn-glow" />
          {many(9, 'tn-ember', 0.73)}
        </>
      )}
      {world === 'himalaya' && (
        <>
          <Pic src={snow} c="tn-snow" />
          <Pic src={cloud} c="tn-cloud" />
          <Pic src={kite} c="tn-kite" />
          {many(10, 'tn-flake', 0.9)}
        </>
      )}
      {world === 'ocean' && (
        <>
          <i className="tn-ray" />
          <i className="tn-ray tn-ray2" />
          <span className="tn-fish">
            <Pic src={fishA} c="" />
          </span>
          <span className="tn-fish tn-fish2">
            <Pic src={fishB} c="" />
          </span>
          <Pic src={kelp} c="tn-sway tn-kelp1" />
          <Pic src={kelp} c="tn-sway tn-kelp2" />
          <Pic src={coral} c="tn-coral" />
          {many(8, 'tn-bubble', 0.95)}
        </>
      )}
      {world === 'monsoon' && (
        <>
          <Pic src={hills} c="tn-hills" />
          <Pic src={rainCloud} c="tn-cloud" />
          <Pic src={train} c="tn-train" />
          <Pic src={palm} c="tn-sway tn-palm" />
          {many(18, 'tn-rain', 0.13)}
          <i className="tn-flash" />
        </>
      )}
      {world === null && null}
    </div>
  );
}
