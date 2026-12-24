// Zone 4: the tank. Real water as high as today's share of the goal; today's bar hangs in it, hot above the waterline and
// steel below. The four valves add water.
import { useEffect, useRef } from 'react';
import tank from '../../../assets/worlds/volcano/w2_tank.webp';
import rail from '../../../assets/worlds/volcano/w2_rail.webp';
import chain from '../../../assets/worlds/volcano/w2_chain.webp';
import valve from '../../../assets/worlds/volcano/w2_valve.webp';
import hot from '../../../assets/worlds/volcano/w2_ingHot.webp';
import cold from '../../../assets/worlds/volcano/w2_ingCold.webp';
import sea from '../../../assets/worlds/volcano/w1_sea.webp';
import { Icon } from '../../../components/kit';
import { WorldFoot } from '../parts';
import { animateAll, Pic, useCount, useStage } from '../stage';
import { WATER_STEPS, type WorldProps } from '../types';
import { ASH } from './art';

const SIZE: Record<number, number> = { 100: 52, 200: 60, 250: 66, 500: 74 };
const WAVE = 'M0 9 ' + Array.from({ length: 8 }, () => 'q16.25 -6 32.5 0t32.5 0').join(' ');
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

export function Tank({ m, a }: WorldProps) {
  const stage = useStage();
  const { ml, goal, f, reached } = m.water;
  const shown = useCount(ml);
  const before = useRef({ ml, reached });
  // whatever added the water (a valve, the widget, an alert): it pours in, the bar hisses, the chain shakes
  useEffect(() => {
    const was = before.current;
    before.current = { ml, reached };
    if (ml <= was.ml) return;
    const el = stage.current;
    const done = reached && !was.reached;
    animateAll(el, '.vo-pour', (n) =>
      n.animate(
        [
          { opacity: 0, transform: 'scaleY(0)' },
          { opacity: 0.95, transform: 'scaleY(1)', offset: 0.18 },
          { opacity: 0.95, transform: 'scaleY(1)', offset: 0.8 },
          { opacity: 0, transform: 'scaleY(1)' },
        ],
        { duration: 1500, easing: 'ease-in' },
      ),
    );
    animateAll(el, '[data-st]', (n) =>
      n.animate([{ scale: '1' }, { scale: done ? '3.4' : '2.2', offset: 0.4 }, { scale: '1' }], {
        duration: done ? 4200 : 2600,
        easing: 'ease-out',
      }),
    );
    animateAll(el, '[data-h]', (n) =>
      n.animate([{ rotate: '0deg' }, { rotate: '5deg' }, { rotate: '-4deg' }, { rotate: '2deg' }, { rotate: '0deg' }], {
        duration: 2400,
        delay: Number(n.dataset.h) * 60,
        easing: 'ease-in-out',
      }),
    );
    if (done)
      animateAll(el, '.vo-shine', (n) =>
        n.animate(
          [
            { opacity: 0, transform: 'scale(.3)' },
            { opacity: 1, transform: 'scale(1)', offset: 0.35 },
            { opacity: 0, transform: 'scale(1.5)' },
          ],
          { duration: 2200, delay: 900, easing: 'ease-out' },
        ),
      );
  }, [ml, reached, stage]);
  const add = (n: number) => {
    // five spokes: two fifths of a turn looks the same again at the end
    animateAll(stage.current, `[data-add="${n}"] img`, (v) =>
      v.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(144deg)' }], {
        duration: 1000,
        easing: 'cubic-bezier(.3,1.3,.5,1)',
      }),
    );
    a.addWater(n);
  };
  const down = Math.round(172 - f * 166);
  const today = m.week.find((d) => d.today)?.name || 'Today';
  return (
    <section className="vo-tank" data-zone="tank" aria-label="Water today">
      <div className="vo-tank-in">
        <Pic className="vo-chain" src={chain} x={306} y={16} w={12} h={109} />
        <div className="vo-glass" aria-hidden="true">
          <span className="vo-pour" />
          <div className="vo-sea" style={{ transform: `translateY(${down}px)` }}>
            <svg className="vo-wave" viewBox="0 0 520 16" width="520" height="16">
              <path d={WAVE + 'V16H0z'} fill="#3f9fb0" />
            </svg>
            <img src={sea} alt="" draggable={false} />
            <svg className="vo-wave vo-wave2" viewBox="0 0 520 16" width="520" height="16">
              <path d={WAVE} fill="none" stroke="#e6fbff" strokeWidth="1.6" />
            </svg>
          </div>
          {f > 0.12 && (
            <span className="vo-bubs">
              {[0, 13, 26, 39, 8].map((x, i) => (
                <i
                  key={x}
                  style={{ left: x, animationDuration: 2.2 + i * 0.3 + 's', animationDelay: -i * 0.7 + 's' }}
                />
              ))}
            </span>
          )}
          <Pic src={hot} x={250} y={16} w={58} h={116} />
          <div className="vo-wet" style={{ transform: `translateY(${down}px)` }}>
            <div style={{ transform: `translateY(${-down}px)` }}>
              <Pic src={cold} x={10} y={16} w={58} h={116} />
            </div>
          </div>
          <span className="vo-shine" />
        </div>
        <span className="vo-steam" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} data-st={i} style={{ left: -8 + i * 18 }}>
              <img
                src={ASH[i]}
                alt=""
                draggable={false}
                style={{ animationDuration: 3.6 + i * 0.5 + 's', animationDelay: -i * 1.2 + 's' }}
              />
            </span>
          ))}
        </span>
        <Pic src={tank} x={0} y={74} w={390} h={310} />
        <Pic src={rail} x={0} y={2} w={390} h={30} />
        <span className="vo-today">{today}</span>
        <div className="vo-num">
          <h2 id="wd-ml" className={ml >= 10000 ? 'is-long' : undefined}>
            {fmt(shown)}
          </h2>
          <p id="wd-left">
            {reached ? 'Goal reached' + (ml > goal ? ', ' + fmt(ml - goal) + ' ml over' : '') : m.water.leftText}
          </p>
        </div>
        <button type="button" id="wd-undo" disabled={!m.water.canUndo} onClick={() => a.undoWater()}>
          <Icon name="undo" />
          Undo
        </button>
        <div className="vo-valves" role="group" aria-label="Add water">
          {WATER_STEPS.map((n) => (
            <button key={n} type="button" data-add={n} aria-label={`Add ${n} ml`} onClick={() => add(n)}>
              <img src={valve} alt="" draggable={false} style={{ width: SIZE[n], height: SIZE[n] }} />
              <b>+{n}</b>
            </button>
          ))}
        </div>
      </div>
      <p className="vo-moral">
        {reached
          ? 'Today is steel'
          : 'Today is hot metal. Water cools it to steel, all of it at ' + m.water.goalText + ' ml'}
      </p>
      <WorldFoot />
    </section>
  );
}
