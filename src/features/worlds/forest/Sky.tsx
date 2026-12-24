import type { CSSProperties } from 'react';
import { Icon, haptic, type IconName } from '../../../components/kit';
import { Bell } from '../parts';
import { Pic, useStage } from '../stage';
import type { WorldModel, WorldProps, WorldWeather } from '../types';
import { art } from './art';
import { blow } from './Wind';

const anim = (name: string, s: number, delay = 0, ease = 'ease-in-out') => `${name} ${s}s ${ease} ${delay}s infinite`;
const root0 = '50% 100%';

// kind, x, height, seconds, delay
const MID: [string, number, number, number, number][] = [
  ['B', 18, 196, 6.5, -1],
  ['A', 86, 150, 8, -3],
  ['C', 150, 132, 7.2, -5],
  ['B', 214, 158, 6.8, -2],
  ['A', 262, 206, 7.6, -4],
  ['C', 330, 176, 8.4, -6],
  ['A', 376, 226, 7, -1.5],
];
const MID_R: Record<string, number> = { A: 250 / 540, B: 230 / 540, C: 280 / 540 };
const NEAR: [string, number, number, number, number, number][] = [
  ['C', 352, 350, 8.2, -2, 480 / 900],
  ['A', 18, 420, 7.4, -4, 430 / 900],
  ['B', 396, 470, 9, -6, 360 / 900],
  ['B', 104, 250, 6.6, -1, 360 / 900],
];
const CLOUDS: [string, number, number, number, number, number][] = [
  ['a', 150, 300, 160, 95, -38],
  ['c', 42, 330, 138, 130, -96],
  ['b', 222, 230, 110, 80, -62],
];
// size, top, seconds, delay, wing beat
const BIRDS: [number, number, number, number, number][] = [
  [22, 8, 34, -6, 0.62],
  [17, 26, 34, -7.6, 0.54],
  [19, 0, 34, -8.8, 0.7],
  [15, 30, 47, -30, 0.58],
];
// the same stars every time
const STARS = Array.from({ length: 90 }, (_, i) => {
  const r = (k: number) => {
    const v = Math.sin((i + 1) * k) * 43758.5453;
    return v - Math.floor(v);
  };
  return { x: r(12.9898) * 390, y: r(78.233) * 236, r: [0.6, 0.7, 0.9, 1.2, 1.7][i % 5], o: 0.45 + r(3.7) * 0.55 };
});

const TIME_ICON: Record<WorldModel['part'], IconName> = { dawn: 'sparkle', day: 'sun', dusk: 'mountains', night: 'moon' };
const SKY_ICON: Record<NonNullable<WorldWeather>, IconName> = {
  rain: 'drop',
  storm: 'lightning',
  snow: 'snowflake',
  fog: 'mountains',
  cloud: 'cloud',
};

export function Sky({ m, a, onTime, onWeather }: WorldProps & { onTime: () => void; onWeather: () => void }) {
  const stage = useStage();
  const wx = m.weather;
  const wet = wx === 'rain' || wx === 'storm';
  const calm = !wet && wx !== 'snow';
  const long = m.name.length > 12;
  return (
    <header className="fo-sky" data-zone="">
      <div className="fo-art" aria-hidden="true">
        <div className="fo-air fo-air-day" />
        <div className="fo-air fo-air-dawn" />
        <div className="fo-air fo-air-dusk" />
        <div className="fo-air fo-air-night" />
        <div className="fo-shift">
          <div className="fo-py" style={{ '--p': '150px' } as CSSProperties}>
            <div className="fo-sun">
              <i className="fo-sun-glow" />
              <i className="fo-sun-disc" />
            </div>
          </div>
          <div className="fo-py fo-clouds" style={{ '--p': '90px' } as CSSProperties}>
            {CLOUDS.map(([k, y, w, h, d, dl]) => (
              <Pic key={k} src={art('w1_cloud_' + k)} x={0} y={y} w={w} h={h} style={{ animation: anim('fo-cloud', d, dl, 'linear') }} />
            ))}
          </div>
          <div className="fo-land">
            <div className="fo-py" style={{ '--p': '100px' } as CSSProperties}>
              <Pic className="fo-hills" src={art('w1_hills')} x={-65} y={262} w={520} h={230} />
            </div>
            {m.part !== 'night' && calm && (
              <div className="fo-py fo-birds" style={{ '--p': '60px' } as CSSProperties}>
                {BIRDS.map(([w, t, d, dl, fl]) => (
                  <svg key={t} viewBox="0 0 30 14" width={w} height={w * 0.47} style={{ top: t, animation: anim('fo-fly', d, dl, 'linear') }}>
                    <g style={{ transformOrigin: '15px 9px', animation: anim('fo-flap', fl) }}>
                      <path d="M1 3C6 1 11 4 15 9C19 4 24 1 29 3C24 3 19 7 15 12C11 7 6 3 1 3Z" />
                    </g>
                  </svg>
                ))}
              </div>
            )}
            <div className="fo-py" style={{ '--p': '66px' } as CSSProperties}>
              <Pic src={art('w1_far')} x={-60} y={372} w={520} h={165} t={60} a={1.2} style={{ transformOrigin: root0, animation: anim('fo-sway', 11) }} />
            </div>
            <Pic className="fo-mist" src={art('w1_mistA')} x={-60} y={440} w={640} h={140} style={{ animation: anim('fo-mist', 38) }} />
            <Pic src={art('w1_clear')} x={-5} y={506} w={400} h={180} />
            <div className="fo-py" style={{ '--p': '34px' } as CSSProperties}>
              {MID.map(([k, x, h, d, dl], i) => (
                <Pic
                  key={x}
                  src={art('w1_mid' + k)}
                  x={Math.round(x - (h * MID_R[k]) / 2)}
                  y={556 - h + (i % 3) * 6}
                  w={Math.round(h * MID_R[k])}
                  h={h}
                  t={x}
                  a={2.6}
                  style={{ transformOrigin: root0, animation: anim('fo-sway', d, dl) }}
                />
              ))}
            </div>
            <Pic className="fo-mist" src={art('w1_mistB')} x={-70} y={520} w={640} h={116} style={{ animation: anim('fo-mist', 27, -9) }} />
            {NEAR.map(([k, x, h, d, dl, r]) => (
              <Pic
                key={k + x}
                src={art('w1_near' + k)}
                x={Math.round(x - (h * r) / 2)}
                y={634 - h}
                w={Math.round(h * r)}
                h={h}
                t={x}
                a={4.2}
                style={{ transformOrigin: root0, animation: anim('fo-sway', d, dl) }}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="fo-fx" aria-hidden="true">
        <div className="fo-nightsky">
          <svg viewBox="0 0 390 340" width="390" height="340" fill="#ffffff">
            {STARS.map((s, i) => (
              <circle key={i} cx={s.x} cy={s.y} r={s.r} opacity={s.o} />
            ))}
          </svg>
          <svg className="fo-moon" viewBox="0 0 120 120" width="120" height="120">
            <circle cx="60" cy="60" r="56" fill="#cfe0ff" opacity=".10" />
            <circle cx="60" cy="60" r="42" fill="#cfe0ff" opacity=".13" />
            <circle cx="60" cy="60" r="28" fill="#f6f2dd" />
            <circle cx="51" cy="52" r="6" fill="#d9d4ba" />
            <circle cx="70" cy="66" r="8" fill="#ddd8c0" />
            <circle cx="64" cy="46" r="3.5" fill="#d9d4ba" />
            <circle cx="50" cy="71" r="4" fill="#ddd8c0" />
          </svg>
        </div>
        {m.part === 'night' && calm && (
          <div className="fo-flies">
            {Array.from({ length: 11 }, (_, i) => (
              <i key={i} style={{ left: (i * 83 + 24) % 370, top: (i * 57 + 30) % 300, animation: anim('fo-fly2', 4 + (i % 4), -i * 0.9) }} />
            ))}
          </div>
        )}
        {calm && (
          <div className="fo-leaves">
            {Array.from({ length: 6 }, (_, i) => {
              const z = [14, 11, 16][i % 3];
              return (
                <img
                  key={i}
                  src={art('w1_leaf' + 'AB'[i % 2])}
                  alt=""
                  className="wd-pic"
                  data-l={i}
                  style={{ left: (i * 71 + 60) % 380, top: (i * 37) % 120, width: z, height: z, animation: anim('fo-leaf', 11 + i * 1.7, -i * 3.1, 'linear') }}
                />
              );
            })}
          </div>
        )}
        <div className="fo-wash" />
        {wet && (
          <div className="fo-rainbox">
            <i className="fo-rain" />
            <i className="fo-rain fo-rain2" />
          </div>
        )}
        {wx === 'storm' && <div className="fo-flash" />}
        {wx === 'snow' && (
          <div className="fo-rainbox">
            <i className="fo-snow" />
            <i className="fo-snow fo-snow2" />
          </div>
        )}
      </div>
      <button
        type="button"
        className="fo-trees"
        aria-label="Touch the trees"
        onClick={() => {
          haptic('tap');
          blow(stage.current);
        }}
      />
      <div className="fo-hello">
        <h1 className={long ? 'fo-long' : undefined}>
          <span>{m.name ? m.greeting + ',' : m.greeting}</span>
          {m.name && <span className="fo-name">{m.name}</span>}
        </h1>
        <p>{m.date}</p>
        <Bell m={m} a={a} />
        <div className="fo-peek">
          <button type="button" id="wd-peek-time" aria-label="See another time of day" onClick={onTime}>
            <Icon name={TIME_ICON[m.part]} fill />
          </button>
          <button type="button" id="wd-peek-sky" aria-label="See other weather" onClick={onWeather}>
            <Icon name={wx ? SKY_ICON[wx] : 'cloud'} fill={!!wx} />
          </button>
        </div>
      </div>
    </header>
  );
}
