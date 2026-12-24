// Zone 1: the sky with its real time and weather, the Koli boat on moving waves, and the first metres of water.
import cloudA from '../../../assets/worlds/ocean/w1_cloud_a.webp';
import cloudC from '../../../assets/worlds/ocean/w1_cloud_c.webp';
import sea from '../../../assets/worlds/ocean/w4_top.webp';
import boat from '../../../assets/worlds/ocean/w4_boat.webp';
import edgeA from '../../../assets/worlds/ocean/w4_edgeA.webp';
import edgeB from '../../../assets/worlds/ocean/w4_edgeB.webp';
import { Bell } from '../parts';
import { Pic } from '../stage';
import type { WorldProps } from '../types';
import { Bubbles, Film, RopeStroke, type BubbleSpec, type FilmName } from './art';

const RAYS = [
  [250, 60, 20, 7],
  [312, 40, 12, 5.5],
  [186, 42, 27, 8.4],
  [110, 34, 33, 6.6],
] as const;
const SCHOOL: readonly (readonly [number, number, number, FilmName])[] = [
  [0, 30, 34, 'fish1'],
  [30, 47, 30, 'fish3'],
  [34, 15, 32, 'fish3'],
  [66, 34, 34, 'fish1'],
  [74, 58, 28, 'fish3'],
  [98, 20, 31, 'fish3'],
  [118, 44, 30, 'fish1'],
];
const BUBBLES: readonly BubbleSpec[] = [
  [40, 6, 7, 1],
  [122, 9, 9, 4],
  [204, 5, 6, 2.5],
  [318, 8, 8, 6],
  [356, 5, 9.5, 3],
];
/** Long names get smaller so they stay on one line. */
const nameSize = (n: string) => Math.max(20, Math.min(34, Math.floor(346 / (n.length * 0.6))));

function Weather({ m }: { m: WorldProps['m'] }) {
  const w = m.weather;
  if (!w) return null;
  return (
    <div className="oc-wx" aria-hidden="true">
      {(w === 'rain' || w === 'storm') && (
        <>
          <span className="oc-rain" />
          <span className="oc-rain oc-rain2" />
        </>
      )}
      {w === 'storm' && <span className="oc-flash" />}
      {w === 'snow' && (
        <>
          <span className="oc-snow" />
          <span className="oc-snow oc-snow2" />
        </>
      )}
      {w === 'fog' && (
        <>
          <span className="oc-fog" />
          <span className="oc-fog oc-fog2" />
        </>
      )}
    </div>
  );
}

export function Surface({ m, a, onPoke }: WorldProps & { onPoke: () => void }) {
  const wet = m.weather === 'rain' || m.weather === 'storm' || m.weather === 'snow';
  const dark = m.part === 'night' || m.part === 'dusk';
  return (
    <section className="oc-surface" data-zone="surface" aria-label="Today">
      <div className="oc-sky" aria-hidden="true" />
      <div className="oc-water" aria-hidden="true" />
      <div className="oc-in">
        <div className="oc-skybox" aria-hidden="true">
          <div className="oc-far">
            {m.part === 'night' && (
              <>
                <span className="oc-stars" />
                <span className="oc-stars oc-stars2" />
              </>
            )}
            <span className="oc-sun" />
            <img className="oc-cloud oc-cloud1" src={cloudA} alt="" draggable={false} />
            <img className="oc-cloud oc-cloud2" src={cloudC} alt="" draggable={false} />
            {m.part !== 'night' && !wet && (
              <>
                {[20, 15].map((w, i) => (
                  <svg key={w} className={'oc-bird oc-bird' + i} viewBox="0 0 30 14" width={w} height={w * 0.47}>
                    <path d="M1 3C6 1 11 4 15 9C19 4 24 1 29 3C24 3 19 7 15 12C11 7 6 3 1 3Z" />
                  </svg>
                ))}
              </>
            )}
          </div>
        </div>
        <Pic className="oc-tint" src={sea} x={0} y={196} w={390} h={75} />
        <span className="oc-glint" aria-hidden="true" />
        <div className="oc-wave oc-tint" style={{ top: 243, opacity: 0.8 }} aria-hidden="true">
          <span className="oc-waveB" style={{ backgroundImage: `url(${edgeB})` }} />
        </div>
        <div className="oc-boat" aria-hidden="true">
          <img src={boat} alt="" draggable={false} />
          {dark && <i className="oc-lamp" />}
        </div>
        <div className="oc-wave oc-tint" style={{ top: 251 }} aria-hidden="true">
          <span className="oc-waveA" style={{ backgroundImage: `url(${edgeA})` }} />
        </div>
        <Weather m={m} />
        <div className="oc-rays" aria-hidden="true">
          {RAYS.map(([x, w, r, d]) => (
            <span
              key={x}
              style={{
                left: x,
                width: w,
                transform: `rotate(${r}deg)`,
                animationDuration: d + 's',
                animationDelay: -d / 3 + 's',
              }}
            />
          ))}
        </div>
        <span className="oc-plankton" style={{ top: 290, height: 300 }} aria-hidden="true" />
        <svg className="oc-bend" viewBox="0 0 390 590" width="390" height="590" aria-hidden="true">
          <RopeStroke d="M216 268C213 372 168 420 112 472C66 514 46 540 46 591" />
        </svg>
        <Bubbles list={BUBBLES} rise={290} />
        <div className="oc-swim oc-school" aria-hidden="true">
          <div className="oc-bob">
            {SCHOOL.map(([x, y, w, f], i) => (
              <span key={x} data-f>
                <Film name={f} w={w} x={x} y={y} wait={i * 0.13} />
              </span>
            ))}
          </div>
        </div>
        <div className="oc-swim oc-turtle" aria-hidden="true">
          <div className="oc-bob" data-f>
            <Film name="turtle" w={150} />
          </div>
        </div>
        <div className="oc-swim oc-pair" aria-hidden="true">
          <span data-f>
            <Film name="fish0" w={58} x={0} y={8} flip />
          </span>
          <span data-f>
            <Film name="fish2" w={50} x={64} y={30} flip wait={0.3} />
          </span>
        </div>
        <button type="button" className="oc-poke" aria-label="Touch the water" onClick={onPoke} />
        <header className="oc-hello">
          <h1>
            {m.greeting}
            {m.name ? ',' : ''}
            {m.name && <span style={{ fontSize: nameSize(m.name) }}>{m.name}</span>}
          </h1>
          <p>{m.date}</p>
        </header>
        <div className="oc-bell">
          <Bell m={m} a={a} />
        </div>
      </div>
    </section>
  );
}
