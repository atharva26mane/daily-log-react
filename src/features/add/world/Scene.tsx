// The chosen world as a calm, moving backdrop: the whole page behind Talk to AI ("full"), or a strip at the top of a
// sheet ("strip"). Only pictures the world already uses; sizes are in 390 px design units (cqw), so it fits any width.
// Everything moves with transform and opacity only, and stands still with "reduce motion".
import type { CSSProperties } from 'react';
import type { WorldId } from '../../../lib/settings/look';
import fClear from '../../../assets/worlds/forest/w1_clear.webp';
import cloudA from '../../../assets/worlds/forest/w1_cloud_a.webp';
import cloudC from '../../../assets/worlds/forest/w1_cloud_c.webp';
import fFar from '../../../assets/worlds/forest/w1_far.webp';
import fFernA from '../../../assets/worlds/forest/w1_fernA.webp';
import fFernB from '../../../assets/worlds/forest/w1_fernB.webp';
import fFloor from '../../../assets/worlds/forest/w1_floor.webp';
import fHills from '../../../assets/worlds/forest/w1_hills.webp';
import fLeafA from '../../../assets/worlds/forest/w1_leafA.webp';
import fLeafB from '../../../assets/worlds/forest/w1_leafB.webp';
import fMidA from '../../../assets/worlds/forest/w1_midA.webp';
import fMidB from '../../../assets/worlds/forest/w1_midB.webp';
import fMidC from '../../../assets/worlds/forest/w1_midC.webp';
import mistA from '../../../assets/worlds/forest/w1_mistA.webp';
import mistB from '../../../assets/worlds/forest/w1_mistB.webp';
import fNearA from '../../../assets/worlds/forest/w1_nearA.webp';
import fNearC from '../../../assets/worlds/forest/w1_nearC.webp';
import vPineA from '../../../assets/worlds/volcano/w2_pineA.webp';
import vPineB from '../../../assets/worlds/volcano/w2_pineB.webp';
import vPuff0 from '../../../assets/worlds/volcano/w2_puff0.webp';
import vPuff1 from '../../../assets/worlds/volcano/w2_puff1.webp';
import vPuff2 from '../../../assets/worlds/volcano/w2_puff2.webp';
import vTop from '../../../assets/worlds/volcano/w2_top.webp';
import hKite from '../../../assets/worlds/himalaya/w3_kite.webp';
import hPlane from '../../../assets/worlds/himalaya/w3_plane.webp';
import hSat from '../../../assets/worlds/himalaya/w3_sat.webp';
import hSky from '../../../assets/worlds/himalaya/w3_sky.webp';
import hVill from '../../../assets/worlds/himalaya/w3_vill.webp';
import oBoat from '../../../assets/worlds/ocean/w4_boat.webp';
import oCoralA from '../../../assets/worlds/ocean/w4_coralA.webp';
import oCoralB from '../../../assets/worlds/ocean/w4_coralB.webp';
import oFan from '../../../assets/worlds/ocean/w4_fan.webp';
import oFish0 from '../../../assets/worlds/ocean/w4_fish0.webp';
import oFish1 from '../../../assets/worlds/ocean/w4_fish1.webp';
import oFish2 from '../../../assets/worlds/ocean/w4_fish2.webp';
import oFloor from '../../../assets/worlds/ocean/w4_floor.webp';
import oJelly from '../../../assets/worlds/ocean/w4_jelly.webp';
import oKelpA from '../../../assets/worlds/ocean/w4_kelpA.webp';
import oKelpB from '../../../assets/worlds/ocean/w4_kelpB.webp';
import oReef from '../../../assets/worlds/ocean/w4_reef.webp';
import oTop from '../../../assets/worlds/ocean/w4_top.webp';
import mCloud0 from '../../../assets/worlds/monsoon/w5_st0.webp';
import mCloud1 from '../../../assets/worlds/monsoon/w5_st1.webp';
import mGrass from '../../../assets/worlds/monsoon/w5_grass.webp';
import mHills from '../../../assets/worlds/monsoon/w5_hills.webp';
import mPalmA from '../../../assets/worlds/monsoon/w5_palmA.webp';
import mPalmB from '../../../assets/worlds/monsoon/w5_palmB.webp';
import mTrain from '../../../assets/worlds/monsoon/w5_train.webp';
import mVia from '../../../assets/worlds/monsoon/w5_via.webp';
import '../../../design/worlds/scene.css';

/** One picture: left x, bottom b, width, height; how it moves, how long one move takes, and where in it it starts. */
interface Layer {
  s: string;
  x: number;
  b: number;
  w: number;
  h: number;
  move?: 'sway' | 'fern' | 'drift' | 'mist' | 'leaf' | 'puff' | 'kite' | 'swim' | 'float' | 'train';
  t?: number;
  d?: number;
  /** only in light or only in dark */
  only?: 'l' | 'd';
  o?: number;
  /** a row of pictures played one after the other */
  frames?: number;
  cls?: string;
}

type Scene = { full: Layer[]; strip: Layer[] };

const SCENES: Record<WorldId, Scene> = {
  forest: {
    full: [
      { s: cloudA, x: 0, b: 610, w: 230, h: 122, move: 'drift', t: 120, d: -50 },
      { s: cloudC, x: 0, b: 700, w: 170, h: 71, move: 'drift', t: 150, d: -20, o: 0.8 },
      { s: fHills, x: -65, b: 380, w: 520, h: 230 },
      { s: fFar, x: -60, b: 318, w: 520, h: 165, move: 'sway', t: 11 },
      { s: mistA, x: -60, b: 330, w: 640, h: 140, move: 'mist', t: 38 },
      { s: fClear, x: -5, b: 130, w: 400, h: 240 },
      { s: fMidB, x: -24, b: 292, w: 83, h: 196, move: 'sway', t: 6.5, d: -1 },
      { s: fMidA, x: 54, b: 300, w: 69, h: 150, move: 'sway', t: 8, d: -3 },
      { s: fMidC, x: 262, b: 296, w: 91, h: 176, move: 'sway', t: 7.6, d: -4 },
      { s: fMidA, x: 324, b: 290, w: 104, h: 226, move: 'sway', t: 7, d: -1.5 },
      { s: mistB, x: -70, b: 268, w: 640, h: 116, move: 'mist', t: 27, d: -9, o: 0.8 },
      { s: fNearC, x: 262, b: 150, w: 187, h: 350, move: 'sway', t: 8.2, d: -2 },
      { s: fNearA, x: -92, b: 140, w: 200, h: 420, move: 'sway', t: 7.4, d: -4 },
      { s: fFloor, x: -5, b: 62, w: 400, h: 150 },
      { s: fFernA, x: -50, b: 120, w: 150, h: 121, move: 'fern', t: 5.5 },
      { s: fFernB, x: 292, b: 116, w: 140, h: 107, move: 'fern', t: 6.4, d: -2 },
      { s: fLeafA, x: 120, b: 470, w: 14, h: 14, move: 'leaf', t: 13, d: -2 },
      { s: fLeafB, x: 250, b: 520, w: 12, h: 12, move: 'leaf', t: 16, d: -9 },
      { s: fLeafA, x: 330, b: 500, w: 13, h: 13, move: 'leaf', t: 18, d: -6 },
    ],
    strip: [
      { s: cloudA, x: 0, b: 66, w: 130, h: 69, move: 'drift', t: 110, d: -58 },
      { s: fHills, x: -65, b: -30, w: 520, h: 150 },
      { s: fFar, x: -60, b: -22, w: 520, h: 110, move: 'sway', t: 11 },
      { s: fMidB, x: 232, b: -26, w: 64, h: 128, move: 'sway', t: 6.5, d: -1 },
      { s: fNearA, x: 330, b: -60, w: 92, h: 196, move: 'sway', t: 7.4, d: -4 },
      { s: fNearC, x: 276, b: -70, w: 86, h: 170, move: 'sway', t: 8.2, d: -2 },
      { s: mistB, x: -70, b: -24, w: 640, h: 90, move: 'mist', t: 27, d: -9, o: 0.8 },
      { s: fLeafB, x: 300, b: 90, w: 11, h: 11, move: 'leaf', t: 12, d: -5 },
    ],
  },
  volcano: {
    full: [
      { s: vPuff0, x: 131, b: 390, w: 150, h: 132, move: 'puff', t: 15, d: 0 },
      { s: vPuff1, x: 118, b: 386, w: 176, h: 142, move: 'puff', t: 15, d: -3.75 },
      { s: vPuff2, x: 138, b: 384, w: 150, h: 150, move: 'puff', t: 15, d: -7.5 },
      { s: vPuff0, x: 140, b: 390, w: 150, h: 132, move: 'puff', t: 15, d: -11.25 },
      { s: vTop, x: 0, b: -30, w: 390, h: 500 },
      { s: vPineB, x: 300, b: 62, w: 98, h: 236, move: 'sway', t: 8.6, d: -4 },
      { s: vPineA, x: -58, b: 58, w: 101, h: 214, move: 'sway', t: 8, d: -2 },
      { s: vPineB, x: 262, b: 74, w: 62, h: 150, move: 'sway', t: 7.2, d: -5 },
    ],
    strip: [
      { s: vPuff1, x: 236, b: 62, w: 88, h: 71, move: 'puff', t: 15, d: -2 },
      { s: vPuff2, x: 246, b: 60, w: 76, h: 76, move: 'puff', t: 15, d: -9 },
      { s: vTop, x: 137, b: -190, w: 226, h: 290 },
      { s: vPineA, x: 352, b: -40, w: 62, h: 132, move: 'sway', t: 8, d: -2 },
      { s: vPineB, x: -24, b: -50, w: 50, h: 120, move: 'sway', t: 7.2, d: -5 },
    ],
  },
  himalaya: {
    full: [
      { s: hSky, x: 0, b: 199, w: 390, h: 645, only: 'd' },
      { s: hSat, x: 262, b: 655, w: 104, h: 64, move: 'float', t: 16, only: 'd' },
      { s: cloudA, x: 0, b: 640, w: 210, h: 112, move: 'drift', t: 130, d: -60, only: 'l' },
      { s: hPlane, x: 0, b: 590, w: 62, h: 29, move: 'swim', t: 60, d: -22, only: 'l', cls: 'wa-east' },
      { s: hSky, x: 0, b: 170, w: 390, h: 645, only: 'l', cls: 'wa-peaks' },
      { s: hKite, x: 296, b: 470, w: 56, h: 67, move: 'kite', t: 7, only: 'l' },
      { s: hKite, x: 40, b: 412, w: 30, h: 36, move: 'kite', t: 6, d: -3, only: 'l', cls: 'wa-hue' },
      { s: hVill, x: -20, b: -14, w: 430, h: 307 },
      { s: mistA, x: -110, b: 214, w: 660, h: 130, move: 'mist', t: 40, d: -14, o: 0.8 },
      { s: fNearA, x: -66, b: -30, w: 134, h: 280, move: 'sway', t: 7.4, d: -4 },
      { s: fNearC, x: 310, b: -40, w: 134, h: 250, move: 'sway', t: 8.2, d: -2 },
    ],
    strip: [
      { s: hSky, x: 0, b: -90, w: 390, h: 645, cls: 'wa-peaks' },
      { s: hPlane, x: 0, b: 92, w: 46, h: 21, move: 'swim', t: 48, d: -20, cls: 'wa-east' },
      { s: hKite, x: 316, b: 44, w: 50, h: 60, move: 'kite', t: 7 },
      { s: hKite, x: 262, b: 62, w: 26, h: 31, move: 'kite', t: 6, d: -3, cls: 'wa-hue' },
      { s: mistB, x: -70, b: -24, w: 640, h: 90, move: 'mist', t: 27, d: -9, o: 0.7 },
    ],
  },
  ocean: {
    full: [
      { s: oFloor, x: 0, b: 0, w: 390, h: 340, only: 'd' },
      { s: oReef, x: 0, b: 0, w: 390, h: 310, only: 'l' },
      { s: oFish0, x: 0, b: 425, w: 58, h: 37, move: 'swim', t: 34, d: -8, frames: 8 },
      { s: oFish1, x: 0, b: 372, w: 50, h: 32, move: 'swim', t: 42, d: -26, frames: 8 },
      { s: oFish2, x: 0, b: 300, w: 44, h: 28, move: 'swim', t: 50, d: -16, frames: 8 },
      { s: oJelly, x: 288, b: 420, w: 74, h: 117, move: 'float', t: 14, frames: 10 },
      { s: oJelly, x: 26, b: 330, w: 46, h: 73, move: 'float', t: 18, d: -7, frames: 10, o: 0.75 },
      { s: oKelpA, x: -22, b: 40, w: 96, h: 333, move: 'sway', t: 9, d: -3 },
      { s: oKelpB, x: 330, b: 30, w: 92, h: 318, move: 'sway', t: 8, d: -1 },
      { s: oFan, x: 250, b: 56, w: 116, h: 113, move: 'fern', t: 7, d: -2 },
      { s: oCoralA, x: -10, b: 44, w: 140, h: 94 },
      { s: oCoralB, x: 286, b: 22, w: 128, h: 88 },
    ],
    strip: [
      { s: cloudC, x: 0, b: 72, w: 110, h: 46, move: 'drift', t: 100, d: -60 },
      { s: oTop, x: 0, b: -20, w: 390, h: 75 },
      { s: oBoat, x: 268, b: 32, w: 92, h: 84, move: 'float', t: 7 },
    ],
  },
  monsoon: {
    full: [
      { s: mCloud0, x: 0, b: 690, w: 300, h: 114, move: 'drift', t: 140, d: -70 },
      { s: mCloud1, x: 0, b: 620, w: 230, h: 87, move: 'drift', t: 110, d: -30, o: 0.85 },
      { s: mHills, x: 0, b: 210, w: 390, h: 380 },
      { s: mistA, x: -60, b: 400, w: 640, h: 140, move: 'mist', t: 38 },
      { s: mTrain, x: 0, b: 284, w: 832, h: 65, move: 'train', t: 40, d: -8 },
      { s: mVia, x: -10, b: 136, w: 410, h: 173 },
      { s: mPalmB, x: 268, b: 60, w: 190, h: 281, move: 'sway', t: 6.4, d: -2 },
      { s: mPalmA, x: -112, b: 40, w: 220, h: 322, move: 'sway', t: 7.2, d: -4 },
      { s: mGrass, x: -4, b: 76, w: 398, h: 66 },
    ],
    strip: [
      { s: mCloud1, x: 0, b: 84, w: 180, h: 68, move: 'drift', t: 110, d: -50, o: 0.9 },
      { s: mHills, x: 0, b: -170, w: 390, h: 300 },
      { s: mTrain, x: 0, b: 28, w: 480, h: 38, move: 'train', t: 30, d: -8 },
      { s: mVia, x: -10, b: -74, w: 410, h: 118 },
      { s: mPalmB, x: 306, b: -60, w: 122, h: 180, move: 'sway', t: 6.4, d: -2 },
    ],
  },
};

const u = (n: number) => Math.round((n / 3.9) * 100) / 100 + 'cqw';

function One({ l }: { l: Layer }) {
  const st: CSSProperties = {
    left: u(l.x),
    bottom: u(l.b),
    width: u(l.w),
    height: u(l.h),
    ...(l.o !== undefined ? { opacity: l.o } : {}),
    ...(l.t ? { animationDuration: l.t + 's' } : {}),
    ...(l.d ? { animationDelay: l.d + 's' } : {}),
  };
  const cls = ['wa-l', l.move ? 'wa-' + l.move : '', l.only ? 'wa-only-' + l.only : '', l.cls || '']
    .filter(Boolean)
    .join(' ');
  if (l.frames)
    return (
      <span className={cls + ' wa-frames'} style={st}>
        <img
          src={l.s}
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
          style={{ width: l.frames * 100 + '%', animationTimingFunction: 'steps(' + l.frames + ')' }}
        />
      </span>
    );
  return <img src={l.s} alt="" draggable={false} loading="lazy" decoding="async" className={cls} style={st} />;
}

export function WorldScene({ world, kind }: { world: WorldId; kind: 'full' | 'strip' }) {
  const full = kind === 'full';
  return (
    <div className={'wa-scene wa-' + kind} data-scene={world} aria-hidden="true">
      <div className="wa-sky" />
      <div className="wa-stars wa-only-d" />
      <div className="wa-in">
        {SCENES[world][kind].map((l, i) => (
          <One key={i} l={l} />
        ))}
      </div>
      <div className="wa-dim wa-only-d" />
      {world === 'monsoon' && <div className="wa-rain" />}
      {full && <div className="wa-ground" />}
    </div>
  );
}
