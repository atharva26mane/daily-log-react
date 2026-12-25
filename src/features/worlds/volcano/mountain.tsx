// Zone 1: the sky and the smoking volcano. Light follows the real hour and weather; a tap makes it erupt.
import top from '../../../assets/worlds/volcano/w2_top.webp';
import maskTop from '../../../assets/worlds/volcano/w2_maskTop.webp';
import pineA from '../../../assets/worlds/volcano/w2_pineA.webp';
import pineB from '../../../assets/worlds/volcano/w2_pineB.webp';
import pineC from '../../../assets/worlds/volcano/w2_pineC.webp';
import cloudA from '../../../assets/worlds/volcano/w1_cloud_a.webp';
import cloudC from '../../../assets/worlds/volcano/w1_cloud_c.webp';
import { Icon } from '../../../components/kit';
import { Bell } from '../parts';
import { Pic } from '../stage';
import type { WorldProps } from '../types';
import { Embers, LavaFlow, smoke, type Ember } from './art';

const PUFFS = [
  [150, 132],
  [176, 142],
  [150, 150],
] as const;
/** picture, x of the foot, height, y of the foot, seconds, gust */
const PINES = [
  [pineC, 0.5, 30, 96, 274, 6, 1.5],
  [pineC, 0.5, 352, 104, 278, 7, 1.8],
  [pineC, 0.5, 70, 70, 266, 6.6, 1.3],
  [pineA, 330 / 700, 8, 214, 396, 8, 3.4],
  [pineB, 290 / 700, 378, 236, 398, 8.6, 3.4],
  [pineB, 290 / 700, 336, 150, 390, 7.2, 2.9],
] as const;
const CRATER: readonly Ember[] = [
  [204, 22, 3, 30, 120, 5.2, 1],
  [211, 28, 2, -22, 90, 6.4, 4],
  [217, 24, 4, 44, 140, 7.1, 2],
  [208, 30, 3, 8, 104, 4.6, 3],
  [224, 26, 2, 52, 84, 8, 6],
];
const SLOPE: readonly Ember[] = [
  [138, 330, 3, 26, 130, 7, 2],
  [182, 316, 2, -18, 96, 5.4, 4],
  [226, 304, 3, 34, 110, 8.2, 6],
  [250, 340, 2, 14, 84, 6.1, 1],
];
/** lava bombs of an eruption: x they land at, how high, size */
const BOMBS = [
  [-92, 118, 7],
  [64, 86, 9],
  [-40, 138, 6],
  [138, 104, 10],
  [-128, 62, 7],
  [96, 132, 8],
  [34, 72, 6],
  [-70, 94, 9],
  [150, 56, 7],
  [-34, 110, 5],
] as const;
const STARS = Array.from({ length: 44 }, (_, i) => [
  (i * 97 + 31) % 390,
  (i * i * 23 + i * 41) % 250,
  [0.6, 0.8, 1.1][i % 3],
  0.3 + ((i * 7) % 10) / 14,
]);
const nameSize = (n: string) => (n.length > 22 ? 24 : n.length > 13 ? 30 : 40);

function Weather({ m }: { m: WorldProps['m'] }) {
  const w = m.weather;
  if (!w) return null;
  return (
    <div className="vo-wx" aria-hidden="true">
      {(w === 'rain' || w === 'storm') && (
        <>
          <span className="vo-rain" />
          <span className="vo-rain vo-rain2" />
        </>
      )}
      {w === 'storm' && <span className="vo-flash" />}
      {w === 'snow' && (
        <>
          <span className="vo-snow" />
          <span className="vo-snow vo-snow2" />
        </>
      )}
      {w === 'fog' && (
        <>
          <span className="vo-fog" />
          <span className="vo-fog vo-fog2" />
        </>
      )}
    </div>
  );
}

export function Mountain({ m, a, onErupt }: WorldProps & { onErupt: () => void }) {
  const puffs = smoke(m);
  // rain and snow move too: fewer puffs then
  const count = m.weather ? 6 : 8;
  const cloudy = !!m.weather || m.part === 'day' || m.part === 'dawn';
  return (
    <section className="vo-top" data-zone="mountain" aria-label="Today">
      <div className="vo-sky" aria-hidden="true">
        {m.part !== 'day' && !m.weather && (
          <svg className="vo-stars" viewBox="0 0 390 250" width="390" height="250">
            {STARS.map(([x, y, r, o]) => (
              <circle key={x + ':' + y} cx={x} cy={y} r={r} opacity={o} />
            ))}
          </svg>
        )}
        {!m.weather && <span className="vo-sun" />}
        {cloudy && (
          <>
            <img className="vo-cloud vo-cloud1" src={cloudA} alt="" draggable={false} />
            <img className="vo-cloud vo-cloud2" src={cloudC} alt="" draggable={false} />
          </>
        )}
      </div>
      <header className="vo-hello">
        <div>
          <h1>
            {m.greeting}
            {m.name ? ',' : ''}
            {m.name && <span style={{ fontSize: nameSize(m.name) }}>{m.name}</span>}
          </h1>
          <p>{m.date}</p>
        </div>
        <div className="vo-hello-btns">
          <Bell m={m} a={a} />
          <button type="button" className="vo-hot vo-fire" aria-label="Make the volcano erupt" onClick={onErupt}>
            <Icon name="flame" />
          </button>
        </div>
      </header>
      <div className="vo-mount">
        <div className="vo-smoke" aria-hidden="true">
          <span className="vo-glow vo-breath" />
          {Array.from({ length: count }, (_, i) => {
            const [w, h] = PUFFS[i % 3];
            return (
              <span
                key={i}
                data-pf={i}
                style={{ left: 212 - w / 2 + ((i % 3) - 1) * 7, top: -h / 2 - 10, width: w, height: h }}
              >
                <img src={puffs[i % 3]} alt="" draggable={false} style={{ animationDelay: (-i * 15) / count + 's' }} />
              </span>
            );
          })}
          {m.weather !== 'snow' && (
            <svg className="vo-bolt" viewBox="0 0 90 120" width="90" height="120">
              <path d="M52 2l-12 30 15 6-22 30 12 5-18 42M40 32l-18 16M45 73l20 14" />
            </svg>
          )}
        </div>
        <Pic className="vo-land" src={top} x={0} y={0} w={390} h={500} />
        <LavaFlow mask={maskTop} className="vo-lava-top" />
        <span className="vo-crater vo-breath" aria-hidden="true" />
        {PINES.map(([src, r, x, h, foot, d, g]) => (
          <Pic
            key={x}
            className="vo-pine"
            src={src}
            x={Math.round(x - (h * r) / 2)}
            y={foot - h}
            w={Math.round(h * r)}
            h={h}
            t={x}
            a={g}
            style={{ animationDuration: d + 's', animationDelay: -d / 3 + 's' }}
          />
        ))}
        <Embers list={CRATER} />
        {!m.weather && <Embers list={SLOPE} />}
        <span className="vo-bombs" aria-hidden="true">
          {BOMBS.map(([x, up, w], i) => (
            <i key={x} data-bomb={i} data-x={x} data-up={up} style={{ width: w, height: w }} />
          ))}
        </span>
        <button type="button" className="vo-touch" tabIndex={-1} aria-hidden="true" data-erupt onClick={onErupt} />
      </div>
      <Weather m={m} />
    </section>
  );
}
