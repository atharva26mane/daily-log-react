// Zone 3: the week on the reef. An open oyster with its pearl for every day the goal was reached.
import reef from '../../../assets/worlds/ocean/w4_reef.webp';
import kelpA from '../../../assets/worlds/ocean/w4_kelpA.webp';
import kelpB from '../../../assets/worlds/ocean/w4_kelpB.webp';
import fan from '../../../assets/worlds/ocean/w4_fan.webp';
import tube from '../../../assets/worlds/ocean/w4_tube.webp';
import coralA from '../../../assets/worlds/ocean/w4_coralA.webp';
import coralB from '../../../assets/worlds/ocean/w4_coralB.webp';
import brain from '../../../assets/worlds/ocean/w4_brain.webp';
import open from '../../../assets/worlds/ocean/w4_oyOpen.webp';
import half from '../../../assets/worlds/ocean/w4_oyHalf.webp';
import shut from '../../../assets/worlds/ocean/w4_oyShut.webp';
import { Pic } from '../stage';
import type { WorldDay, WorldProps } from '../types';
import { Film } from './art';

/** Monday to Sunday: four on the ledge, three on the sand below. */
const SPOTS = [
  [14, 158],
  [104, 172],
  [194, 158],
  [284, 174],
  [38, 258],
  [138, 266],
  [238, 262],
] as const;

function Oyster({ d, i, a }: { d: WorldDay; i: number; a: WorldProps['a'] }) {
  const [x, y] = SPOTS[i] || SPOTS[0];
  const state = d.reached
    ? 'goal reached'
    : d.today
      ? 'today, goal not reached yet'
      : d.future
        ? 'still to come'
        : 'goal missed';
  return (
    <button
      type="button"
      className={'oc-oy' + (d.today ? ' is-today' : '') + (d.future ? ' is-future' : '')}
      data-day={d.key}
      style={{ left: x, top: y }}
      aria-label={d.label + ', ' + state}
      disabled={d.future}
      onClick={() => a.openDay(d.key)}
    >
      <img className="oc-tint2" src={d.reached ? open : d.today ? half : shut} alt="" draggable={false} />
      <span>{d.name}</span>
    </button>
  );
}

export function Reef({ m, a }: WorldProps) {
  const pearls = m.week.filter((d) => d.reached).length;
  const plant = (src: string, x: number, bottom: number, w: number, h: number, d: number, am: number) => (
    <Pic
      className="oc-tint2 oc-sway"
      src={src}
      x={x}
      y={bottom - h}
      w={w}
      h={h}
      t={Math.max(0, x)}
      a={am}
      style={{ animationDuration: d + 's', animationDelay: -d / 3 + 's' }}
    />
  );
  return (
    <section className="oc-reef" data-zone="reef" aria-label="Your week">
      <h2>Your week on the reef</h2>
      <p>
        {pearls
          ? pearls + (pearls === 1 ? ' pearl' : ' pearls') + ' so far, one for every day you reached your goal'
          : 'A pearl for every day you reach your goal'}
      </p>
      {plant(kelpA, 300, 285, 62, 215, 7, 5)}
      <Pic className="oc-tint2" src={reef} x={0} y={94} w={390} h={310} />
      {plant(kelpB, -14, 250, 50, 172, 6.4, 6)}
      {plant(fan, 44, 204, 104, 101, 8, 3)}
      <Pic className="oc-tint2" src={tube} x={142} y={118} w={74} h={86} />
      {plant(coralB, 206, 206, 116, 80, 9, 2)}
      <Pic className="oc-tint2" src={brain} x={318} y={168} w={70} h={54} />
      {plant(coralA, -62, 312, 120, 81, 8.6, 2)}
      <span className="oc-hover" style={{ left: 226, top: 108, animationDuration: '6s' }} aria-hidden="true">
        <Film name="fish0" w={46} />
      </span>
      <span className="oc-hover" style={{ left: 104, top: 100, animationDuration: '7.4s' }} aria-hidden="true">
        <Film name="fish2" w={40} wait={0.2} />
      </span>
      {m.week.map((d, i) => (
        <Oyster key={d.key} d={d} i={i} a={a} />
      ))}
      {plant(kelpA, 344, 392, 70, 242, 7.4, 6)}
      {plant(kelpB, -30, 394, 58, 200, 6.8, 6)}
    </section>
  );
}
