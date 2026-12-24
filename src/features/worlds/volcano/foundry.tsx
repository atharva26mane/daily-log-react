// Zone 3: the foundry, then the week as ingots on a chain: steel = goal reached, still hot = missed, empty hook = to come.
import bot from '../../../assets/worlds/volcano/w2_bot.webp';
import mask2 from '../../../assets/worlds/volcano/w2_mask2.webp';
import gear from '../../../assets/worlds/volcano/w2_gear.webp';
import rail from '../../../assets/worlds/volcano/w2_rail.webp';
import chain from '../../../assets/worlds/volcano/w2_chain.webp';
import cold from '../../../assets/worlds/volcano/w2_ingCold.webp';
import warm from '../../../assets/worlds/volcano/w2_ingWarm.webp';
import { animateAll, Pic, useStage } from '../stage';
import type { WorldDay, WorldProps } from '../types';
import { Embers, LavaFlow, type Ember } from './art';

/** centre x, centre y, size, seconds, turns back */
const GEARS = [
  [370, 225, 120, 26, false],
  [359, 153, 74, 17, true],
  [352, 113, 46, 12, false],
  [87, 209, 96, 22, true],
  [29, 181, 80, 20, false],
] as const;
const SPARKS: readonly Ember[] = [
  [142, 394, 3, -34, 120, 4.4, 1],
  [150, 402, 4, 28, 160, 5.2, 3],
  [158, 392, 3, 52, 140, 6, 2],
  [164, 404, 2, -16, 110, 4.8, 4],
  [172, 396, 4, 40, 90, 5.6, 5],
  [154, 408, 3, -40, 90, 6.4, 0.6],
];
/** chain lengths, so the week does not hang in one line */
const HANG = [26, 36, 24, 40, 28, 38, 30];

export function Foundry() {
  const stage = useStage();
  const stoke = () =>
    animateAll(stage.current, '[data-spark]', (n) => {
      const k = Number(n.dataset.spark);
      n.animate(
        [
          { transform: 'translate(0, 0) scale(1)', opacity: 1 },
          {
            transform: `translate(${(k - 5.5) * 15}px, ${-60 - ((k * 37) % 90)}px) scale(1.2)`,
            opacity: 1,
            offset: 0.4,
          },
          { transform: `translate(${(k - 5.5) * 24}px, 40px) scale(.4)`, opacity: 0 },
        ],
        { duration: 1500, delay: (k % 4) * 90, easing: 'cubic-bezier(.2,.7,.5,1)' },
      );
    });
  return (
    <div className="vo-foundry" data-zone="foundry">
      <Pic src={bot} x={0} y={0} w={390} h={620} />
      <LavaFlow mask={mask2} className="vo-lava-pour" />
      <span className="vo-ladle vo-breath" aria-hidden="true" />
      {GEARS.map(([x, y, s, d, back]) => (
        <Pic
          key={x}
          className="vo-gear"
          src={gear}
          x={x - s / 2}
          y={y - s / 2}
          w={s}
          h={s}
          style={{ animationDuration: d + 's', animationDirection: back ? 'reverse' : 'normal' }}
        />
      ))}
      <Embers list={SPARKS} />
      <span className="vo-sparks" aria-hidden="true">
        {Array.from({ length: 12 }, (_, k) => (
          <i key={k} data-spark={k} />
        ))}
      </span>
      <span className="vo-floor" aria-hidden="true" />
      <button type="button" className="vo-stoke" aria-label="Make sparks" onClick={stoke} />
    </div>
  );
}

function Day({ d, i, a }: { d: WorldDay; i: number; a: WorldProps['a'] }) {
  const state = d.reached
    ? 'goal reached'
    : d.today
      ? 'today, still in the tank'
      : d.future
        ? 'still to come'
        : 'goal missed';
  const kind = d.reached ? 'is-steel' : d.today ? 'is-now' : d.future ? 'is-future' : 'is-hot';
  const L = HANG[i % 7];
  return (
    <button
      type="button"
      className={'vo-ing ' + kind + (d.today ? ' is-today' : '')}
      data-day={d.key}
      data-h={i}
      aria-label={d.label + ', ' + state}
      disabled={d.future}
      style={{ animationDuration: 4.6 + i * 0.35 + 's', animationDelay: -i * 1.3 + 's' }}
      onClick={() => a.openDay(d.key)}
    >
      <img src={chain} alt="" draggable={false} style={{ clipPath: `inset(0 0 ${109 - L - 6}px 0)` }} />
      {d.reached || (!d.today && !d.future) ? (
        <img className="vo-bar-pic" src={d.reached ? cold : warm} alt="" draggable={false} style={{ top: L - 6 }} />
      ) : (
        <svg viewBox="0 0 24 34" width="24" height="34" style={{ top: L + 2 }} aria-hidden="true">
          <path d="M12 2v13c0 3 7 4 7 10a7 7 0 0 1-14 1" />
        </svg>
      )}
      <span style={{ top: d.reached || (!d.today && !d.future) ? L + 28 : L + 40 }}>{d.name}</span>
    </button>
  );
}

export function Week({ m, a }: WorldProps) {
  return (
    <section className="vo-week" data-zone="week" aria-label="Your week">
      <h2>Your week on the chain</h2>
      <p>Reach your water goal and that day cools to steel</p>
      <div className="vo-hang">
        {m.week.map((d, i) => (
          <Day key={d.key} d={d} i={i} a={a} />
        ))}
        <Pic src={rail} x={0} y={0} w={390} h={30} />
      </div>
    </section>
  );
}
