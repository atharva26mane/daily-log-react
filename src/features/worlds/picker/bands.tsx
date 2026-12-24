// The scenery of the five bands. Same pictures and places as docs/worlds/pick.py; sprites and falls move by transform
// (not background-position), so the phone's graphics chip does the work.
import type { CSSProperties, ReactNode } from 'react';
import type { WorldId } from '../../../lib/settings/look';
import cloudA from '../../../assets/worlds/forest/w1_cloud_a.webp';
import cloudB from '../../../assets/worlds/forest/w1_cloud_b.webp';
import cloudC from '../../../assets/worlds/forest/w1_cloud_c.webp';
import hills from '../../../assets/worlds/forest/w1_hills.webp';
import midA from '../../../assets/worlds/forest/w1_midA.webp';
import midB from '../../../assets/worlds/forest/w1_midB.webp';
import midC from '../../../assets/worlds/forest/w1_midC.webp';
import nearA from '../../../assets/worlds/forest/w1_nearA.webp';
import nearB from '../../../assets/worlds/forest/w1_nearB.webp';
import nearC from '../../../assets/worlds/forest/w1_nearC.webp';
import mistA from '../../../assets/worlds/forest/w1_mistA.webp';
import floor from '../../../assets/worlds/forest/w1_floor.webp';
import leafA from '../../../assets/worlds/forest/w1_leafA.webp';
import leafB from '../../../assets/worlds/forest/w1_leafB.webp';
import vTop from '../../../assets/worlds/volcano/w2_top.webp';
import puff0 from '../../../assets/worlds/volcano/w2_puff0.webp';
import puff1 from '../../../assets/worlds/volcano/w2_puff1.webp';
import puff2 from '../../../assets/worlds/volcano/w2_puff2.webp';
import pineA from '../../../assets/worlds/volcano/w2_pineA.webp';
import pineB from '../../../assets/worlds/volcano/w2_pineB.webp';
import sky from '../../../assets/worlds/himalaya/w3_sky.webp';
import astro from '../../../assets/worlds/himalaya/w3_astro.webp';
import plane from '../../../assets/worlds/himalaya/w3_plane.webp';
import flagBlue from '../../../assets/worlds/himalaya/w3_flag_blue.webp';
import flagWhite from '../../../assets/worlds/himalaya/w3_flag_white.webp';
import flagRed from '../../../assets/worlds/himalaya/w3_flag_red.webp';
import flagGreen from '../../../assets/worlds/himalaya/w3_flag_green.webp';
import seaTop from '../../../assets/worlds/ocean/w4_top.webp';
import boat from '../../../assets/worlds/ocean/w4_boat.webp';
import edgeA from '../../../assets/worlds/ocean/w4_edgeA.webp';
import turtle from '../../../assets/worlds/ocean/w4_turtle.webp';
import fish from '../../../assets/worlds/ocean/w4_fish3.webp';
import storm from '../../../assets/worlds/monsoon/w5_st0.webp';
import ghats from '../../../assets/worlds/monsoon/w5_hills.webp';
import fall from '../../../assets/worlds/monsoon/w5_fall.webp';
import mistB from '../../../assets/worlds/monsoon/w1_mistB.webp';
import train from '../../../assets/worlds/monsoon/w5_train.webp';
import viaduct from '../../../assets/worlds/monsoon/w5_via.webp';
import palmA from '../../../assets/worlds/monsoon/w5_palmA.webp';
import palmB from '../../../assets/worlds/monsoon/w5_palmB.webp';

const box = (left: number, top: number, width: number, height: number, more?: CSSProperties): CSSProperties => ({
  left,
  top,
  width,
  height,
  ...more,
});
const move = (name: string, s: number, delay = 0, how = 'ease-in-out') =>
  `wpk-${name} ${s}s ${how} -${delay}s infinite`;

function Im({ src, at, style }: { src: string; at: [number, number, number, number]; style?: CSSProperties }) {
  return <img src={src} alt="" loading="lazy" decoding="async" draggable={false} style={box(...at, style)} />;
}
/** A tree: its foot is at x, y; data-t / data-a let the gust bend it. */
function Tree({
  src,
  x,
  y,
  h,
  r,
  d,
  i,
  a,
}: {
  src: string;
  x: number;
  y: number;
  h: number;
  r: number;
  d: number;
  i: number;
  a: number;
}) {
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      className="wpk-tree"
      data-t={x}
      data-a={a}
      style={box(Math.round(x - (h * r) / 2), y - h, Math.round(h * r), h, {
        animationDuration: d + 's',
        animationDelay: -i * 2 + 's',
      })}
    />
  );
}
/** One frame box over a strip of n frames. */
function Sprite({
  src,
  n,
  w,
  h,
  s,
  delay = 0,
  style,
}: {
  src: string;
  n: number;
  w: number;
  h: number;
  s: number;
  delay?: number;
  style?: CSSProperties;
}) {
  return (
    <span className="wpk-sprite" style={{ width: w, height: h, ...style }}>
      <img
        src={src}
        alt=""
        decoding="async"
        draggable={false}
        style={{ width: w * n, height: h, animation: `wpk-strip ${s}s steps(${n}) -${delay}s infinite` }}
      />
    </span>
  );
}
const Fill = ({ bg }: { bg: string }) => <span className="wpk-fill" style={{ background: bg }} />;

const STARS: ReadonlyArray<ReadonlyArray<[number, number, number]>> = [
  [
    [24, 20, 1.2],
    [118, 14, 0.9],
    [226, 28, 1.6],
    [350, 16, 0.9],
  ],
  [
    [62, 34, 0.9],
    [170, 96, 1.2],
    [292, 12, 1.2],
    [378, 104, 1.6],
  ],
  [
    [14, 104, 1.6],
    [204, 60, 0.9],
    [262, 82, 0.9],
    [330, 30, 1.2],
  ],
  [
    [92, 108, 1.2],
    [146, 30, 1.6],
    [250, 108, 1.2],
    [288, 56, 0.9],
  ],
];
const FLAGS = [flagBlue, flagWhite, flagRed, flagGreen, flagBlue, flagWhite, flagRed];
const ROPE_Y = 336 - 126;
const rope = (x: number) => {
  const p = (x + 5) / 400;
  return ROPE_Y - 10 + 80 * p * (1 - p) - 8 * p;
};
function Himalaya() {
  const pts = Array.from({ length: 30 }, (_, i) => i * 14 - 6);
  return (
    <>
      <Im src={sky} at={[0, -232, 390, 645]} />
      <svg className="wpk-abs" viewBox="0 0 390 120" width="390" height="120" style={{ left: 0, top: 0 }} fill="#fff">
        {STARS.map((g, i) => (
          <g key={i} style={{ animation: move('twinkle', 3 + i * 0.9, i * 1.3) }}>
            {g.map(([x, y, r]) => (
              <circle key={x} cx={x} cy={y} r={r} />
            ))}
          </g>
        ))}
      </svg>
      <span className="wpk-abs" style={box(300, 62, 64, 84, { animation: move('float', 15) })}>
        <Sprite src={astro} n={10} w={64} h={84} s={1.7} />
      </span>
      <span className="wpk-abs" style={{ left: 0, top: 126, animation: move('plane', 34, 9, 'linear') }}>
        <span
          className="wpk-abs"
          style={box(-200, 14, 212, 3, {
            borderRadius: 3,
            background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.7))',
          })}
        />
        <Im src={plane} at={[0, 0, 66, 31]} />
      </span>
      <Im src={cloudA} at={[0, 216, 250, 132]} style={{ opacity: 0.9, animation: move('cloud', 120, 40, 'linear') }} />
      <Im src={cloudB} at={[0, 250, 230, 106]} style={{ opacity: 0.9, animation: move('cloud', 95, 70, 'linear') }} />
      <svg
        className="wpk-abs"
        viewBox="0 0 390 336"
        width="390"
        height="336"
        style={{ left: 0, top: 0 }}
        fill="none"
        stroke="#4a3a2a"
        strokeWidth="1.6"
      >
        <path d={'M' + pts.map((x) => `${x} ${rope(x).toFixed(1)}`).join('L')} />
      </svg>
      {FLAGS.map((f, i) => (
        <Sprite
          key={i}
          src={f}
          n={12}
          w={51}
          h={60}
          s={1.1}
          delay={i * 0.17}
          style={{ left: 10 + i * 53, top: Math.round(rope(36 + i * 53) - 1), scale: '.84', transformOrigin: '50% 0' }}
        />
      ))}
    </>
  );
}

function Forest() {
  const mid: Array<[string, number, number, number, number]> = [
    [midB, 60, 120, 230 / 540, 6.5],
    [midA, 122, 96, 250 / 540, 8],
    [midC, 176, 86, 280 / 540, 7.2],
    [midB, 236, 104, 230 / 540, 6.8],
    [midA, 292, 130, 250 / 540, 7.6],
  ];
  const near: Array<[string, number, number, number, number]> = [
    [nearA, 14, 238, 430 / 900, 7.4],
    [nearC, 366, 220, 480 / 900, 8.2],
    [nearB, 86, 150, 360 / 900, 6.6],
    [nearB, 322, 132, 360 / 900, 7],
  ];
  return (
    <>
      <Fill bg="linear-gradient(180deg, #7dbbd9 0, #bfe0de 46%, #eef0d2 78%)" />
      <span
        className="wpk-abs"
        style={box(236, 18, 54, 54, {
          borderRadius: 27,
          background: '#fffbe9',
          boxShadow: '0 0 60px 30px rgba(255,240,190,.75)',
        })}
      />
      <Im src={cloudC} at={[0, 14, 230, 96]} style={{ animation: move('cloud', 90, 44, 'linear') }} />
      <Im src={hills} at={[-65, 2, 520, 170]} />
      <svg
        className="wpk-abs"
        viewBox="0 0 30 14"
        width="18"
        height="9"
        style={{ left: 0, top: 40, animation: move('fly', 30, 8, 'linear') }}
      >
        <g style={{ transformOrigin: '15px 9px', animation: move('flap', 0.5) }}>
          <path d="M1 3C6 1 11 4 15 9C19 4 24 1 29 3C24 3 19 7 15 12C11 7 6 3 1 3Z" fill="#27424a" />
        </g>
      </svg>
      {mid.map(([src, x, h, r, d], i) => (
        <Tree key={i} src={src} x={x} y={182} h={h} r={r} d={d} i={i} a={3} />
      ))}
      <Im src={mistA} at={[-60, 118, 640, 110]} style={{ opacity: 0.8 }} />
      {near.map(([src, x, h, r, d], i) => (
        <Tree key={i} src={src} x={x} y={196} h={h} r={r} d={d} i={i} a={5} />
      ))}
      <Im src={floor} at={[-5, 144, 400, 150]} />
      {[0, 1, 2, 3].map((i) => (
        <Im
          key={i}
          src={i % 2 ? leafB : leafA}
          at={[170 + i * 52, 20, 13, 10]}
          style={{ animation: move('leaf', 9 + i * 2, i * 3, 'linear') }}
        />
      ))}
    </>
  );
}

const EMBERS: ReadonlyArray<[number, number, number, number, number]> = [
  [-22, 90, 204, 3, 4.2],
  [8, 70, 211, 2, 3.4],
  [34, 118, 217, 4, 6.1],
  [52, 84, 224, 3, 5],
  [-8, 104, 208, 2, 6.7],
  [20, 58, 221, 3, 3.1],
  [44, 110, 214, 2, 5.6],
];
function Volcano() {
  const t = 20;
  const puffs = [puff0, puff1, puff2];
  const size = [
    [96, 84],
    [108, 88],
    [94, 94],
  ];
  return (
    <>
      <Fill bg="linear-gradient(180deg, #17162f 0, #372a50 24%, #7d4160 48%, #cf6b4c 68%, #ffb56c 84%)" />
      <span
        className="wpk-abs"
        style={box(110, -40, 220, 200, {
          background: 'radial-gradient(closest-side, rgba(255,130,60,.45), rgba(255,130,60,0))',
          animation: move('breathe', 5),
        })}
      />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const [w, h] = size[i % 3];
        return (
          <Im
            key={i}
            src={puffs[i % 3]}
            at={[213 - w / 2, t + 10 - h / 2, w, h]}
            style={{ animation: move('puff', 13, i * 2.17, 'linear') }}
          />
        );
      })}
      <Im src={vTop} at={[0, t, 390, 500]} />
      <Tree src={pineA} x={4} y={264} h={168} r={330 / 700} d={8} i={0} a={4} />
      <Tree src={pineB} x={384} y={264} h={184} r={290 / 700} d={8.6} i={1} a={4} />
      <Tree src={pineB} x={342} y={264} h={112} r={290 / 700} d={7.2} i={2} a={4} />
      {EMBERS.map(([x, y, left, w, s], i) => (
        <span
          key={i}
          className="wpk-abs"
          style={box(left, t + 24, w, w, {
            '--x': x + 'px',
            '--y': -y + 'px',
            borderRadius: '50%',
            background: '#ffc36a',
            boxShadow: '0 0 7px 2px rgba(255,130,40,.75)',
            animation: move('ember', s, i * 0.9, 'linear'),
          } as CSSProperties)}
        />
      ))}
    </>
  );
}

function Ocean() {
  const school: Array<[number, number]> = [
    [0, 12],
    [30, 28],
    [36, 0],
    [66, 16],
    [74, 36],
    [100, 4],
  ];
  return (
    <>
      <Fill bg="linear-gradient(180deg, #8fd0e8 0, #dff1ee 58px, #54c0d6 96px, #1f8fb8 150px, #0c5b8c 100%)" />
      <Im src={seaTop} at={[0, 46, 390, 56]} />
      <span
        className="wpk-abs"
        style={box(218, 4, 110, 100, { transformOrigin: '50% 86%', animation: move('boat', 5.4) })}
      >
        <Im src={boat} at={[0, 0, 110, 100]} />
      </span>
      <span className="wpk-abs" style={box(0, 78, 390, 70, { overflow: 'hidden' })}>
        <span
          className="wpk-abs"
          style={box(0, 0, 1040, 85, {
            background: `url(${edgeA}) 0 0 / 520px 85px repeat-x`,
            animation: move('wave', 12, 0, 'linear'),
          })}
        />
      </span>
      <span className="wpk-abs" style={{ left: 0, top: 100, animation: move('swim', 30, 14, 'linear') }}>
        <Sprite src={turtle} n={12} w={150} h={115} s={1.9} style={{ scale: '.78', transformOrigin: '0 0' }} />
      </span>
      <span className="wpk-abs" style={{ left: 0, top: 110, animation: move('swim', 21, 12, 'linear') }}>
        {school.map(([x, y], i) => (
          <Sprite
            key={x}
            src={fish}
            n={8}
            w={66}
            h={42}
            s={0.62}
            delay={i * 0.11}
            style={{ left: x, top: y, scale: '.5', transformOrigin: '0 0' }}
          />
        ))}
      </span>
      {[6, 8, 5, 9, 6, 7].map((w, i) => (
        <span
          key={i}
          className="wpk-abs"
          style={box(34 + i * 62, 216, w, w, {
            '--x': '6px',
            '--y': '-120px',
            borderRadius: '50%',
            border: '1.2px solid rgba(235,252,255,.9)',
            animation: move('ember', 4.4 + (i % 3) * 1.4, i * 1.1, 'ease-in'),
          } as CSSProperties)}
        />
      ))}
    </>
  );
}

function Monsoon() {
  const falls: Array<[number, number, number, number]> = [
    [248, 122, 7, 44],
    [214, 114, 5, 38],
    [39, 80, 6, 38],
    [319, 142, 6, 40],
  ];
  return (
    <>
      <Fill bg="linear-gradient(180deg, #5d727d 0, #9fb0b6 90px, #c4d1d0 190px)" />
      <Im src={storm} at={[0, -40, 430, 163]} style={{ animation: move('cloud', 150, 70, 'linear') }} />
      <Im src={ghats} at={[0, 20, 390, 380]} />
      {falls.map(([x, y, w, h]) => (
        <span
          key={x}
          className="wpk-abs"
          style={box(x, y, w, h, { overflow: 'hidden', borderRadius: '40% / 8%', opacity: 0.9 })}
        >
          <span
            className="wpk-water"
            style={{ height: h + 90, backgroundImage: `url(${fall})`, backgroundSize: `${Math.round(w * 1.5)}px 90px` }}
          />
        </span>
      ))}
      <Im src={mistB} at={[-90, 110, 640, 110]} style={{ opacity: 0.75 }} />
      <span className="wpk-abs" style={box(0, 94, 390, 52, { overflow: 'hidden' })}>
        <Im src={train} at={[0, 0, 742, 58]} style={{ animation: move('train', 30, 7, 'linear') }} />
      </span>
      <Im src={viaduct} at={[0, 136, 390, 165]} />
      <img
        src={palmA}
        alt=""
        loading="lazy"
        draggable={false}
        data-t={30}
        data-a={5}
        style={box(-92, 58, 190, 278, { transformOrigin: '46% 100%', animation: move('palm', 7.2, 2.4) })}
      />
      <img
        src={palmB}
        alt=""
        loading="lazy"
        draggable={false}
        data-t={340}
        data-a={5}
        style={box(302, 70, 168, 248, { transformOrigin: '46% 100%', animation: move('palm', 6.4, 2.1) })}
      />
      <span className="wpk-rain" style={{ height: 576 }} />
    </>
  );
}

/** Top to bottom as in the design. `scrim` keeps the words readable, `go` is the round button (its colour, its arrow). */
export const BANDS: ReadonlyArray<{
  id: WorldId;
  h: number;
  art: () => ReactNode;
  scrim: string;
  go: [string, string];
}> = [
  { id: 'himalaya', h: 336, art: Himalaya, scrim: 'rgba(14,30,54,.9)', go: ['#f6bd1c', '#17140c'] },
  { id: 'monsoon', h: 246, art: Monsoon, scrim: 'rgba(8,24,18,.94)', go: ['#d92c3f', '#ffffff'] },
  { id: 'forest', h: 236, art: Forest, scrim: 'rgba(6,26,18,.92)', go: ['#ffd36b', '#10302a'] },
  { id: 'ocean', h: 240, art: Ocean, scrim: 'rgba(2,26,46,.94)', go: ['#ff7a4a', '#06283d'] },
  { id: 'volcano', h: 254, art: Volcano, scrim: 'rgba(16,8,8,.92)', go: ['#ffa036', '#2b0f03'] },
];
