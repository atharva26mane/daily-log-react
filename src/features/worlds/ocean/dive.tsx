// Zone 5: the dive. The submarine is as deep as today's share of the real goal; five discoveries wait at 20, 40, 60, 80
// and 100 percent of it, with their real amounts. The bubbles on the sea floor add water.
import { useEffect, useRef } from 'react';
import floor from '../../../assets/worlds/ocean/w4_floor.webp';
import chestOpen from '../../../assets/worlds/ocean/w4_chestOpen.webp';
import chestShut from '../../../assets/worlds/ocean/w4_chestShut.webp';
import { Icon } from '../../../components/kit';
import { WorldFoot } from '../parts';
import { animateAll, gust, Pic, useCount, useStage } from '../stage';
import { WATER_STEPS, type WorldProps } from '../types';
import { Bubbles, Film, type BubbleSpec } from './art';

/** px from the surface to the treasure */
const DEPTH = 450;
const FOUND = ['Turtle', 'Jellyfish', 'Lanternfish', 'Anglerfish', 'Treasure'] as const;
const SIZE: Record<number, number> = { 100: 66, 200: 74, 250: 82, 500: 94 };
const BUBBLES: readonly BubbleSpec[] = [
  [84, 4, 12, 3],
  [190, 5, 9, 6],
  [300, 3, 14, 9],
  [364, 6, 11, 2],
];
const TRAIL: readonly BubbleSpec[] = [
  [0, 8, 1.6, 0.2],
  [3, 5, 2.4, 1.1],
  [6, 6, 2, 1.7],
  [9, 4, 2.7, 0.7],
];
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

function Creature({ i }: { i: number }) {
  if (i === 0) return <Film name="turtle" w={88} x={0} y={4} />;
  if (i === 1) return <Film name="jelly" w={56} x={16} y={-10} />;
  if (i === 2)
    return (
      <>
        <span className="oc-glow oc-glow-fish" />
        <Film name="fish1" w={42} x={2} y={20} />
        <Film name="fish1" w={34} x={46} y={8} wait={0.2} />
        <Film name="fish1" w={36} x={42} y={38} wait={0.4} />
      </>
    );
  return (
    <>
      <Film name="angler" w={96} x={-4} y={0} />
      <span className="oc-glow oc-glow-lure" />
    </>
  );
}

export function Dive({ m, a }: WorldProps) {
  const stage = useStage();
  const { ml, goal, f, reached } = m.water;
  const shown = useCount(ml);
  const before = useRef({ ml, reached });
  // whatever added the water (this bubble, the widget, an alert), the sub blows its tanks; the goal opens the chest
  useEffect(() => {
    const was = before.current;
    before.current = { ml, reached };
    if (ml <= was.ml) return;
    animateAll(stage.current, '.oc-trail', (n) =>
      n.animate([{ scale: '1' }, { scale: '2.2', offset: 0.3 }, { scale: '1' }], { duration: 2200 }),
    );
    gust(stage.current);
    if (reached && !was.reached)
      animateAll(stage.current, '.oc-coin', (n) => {
        const k = Number(n.dataset.k);
        n.animate(
          [
            { transform: 'translate(0, 0) scale(.4)', opacity: 0 },
            { transform: `translate(${(k - 4) * 9}px, ${-90 - (k % 3) * 26}px) scale(1)`, opacity: 1, offset: 0.4 },
            { transform: `translate(${(k - 4) * 15}px, 14px) scale(1)`, opacity: 0 },
          ],
          { duration: 1900, delay: 1300 + k * 90, easing: 'cubic-bezier(.3,.7,.4,1)' },
        );
      });
  }, [ml, reached, stage]);
  const add = (n: number) => {
    animateAll(stage.current, `[data-add="${n}"] .oc-bb`, (b) =>
      b.animate(
        [
          { scale: '1' },
          { scale: '1.28', offset: 0.18 },
          { scale: '.2', opacity: 0, offset: 0.3 },
          { scale: '.2', opacity: 0, offset: 0.55 },
          { scale: '1.08', opacity: 1, offset: 0.85 },
          { scale: '1' },
        ],
        { duration: 1100, easing: 'ease-out' },
      ),
    );
    a.addWater(n);
  };
  const marks = FOUND.map((name, i) => ({ name, at: (goal * (i + 1)) / FOUND.length, i }));
  const nextUp = marks.findIndex((d) => ml < d.at);
  return (
    <section className="oc-dive" data-zone="dive" aria-label="Water today">
      <div className="oc-dive-head">
        <div>
          <h2 id="wd-ml">{fmt(shown)}</h2>
          <span className="oc-unit">ml</span>
          <p id="wd-left">
            {reached ? (ml > goal ? 'Goal reached, ' + fmt(ml - goal) + ' ml over' : 'Goal reached') : m.water.leftText}
          </p>
          <p className="oc-hint">1 metre deeper for every ml</p>
        </div>
        <button
          type="button"
          id="wd-undo"
          className="oc-glass"
          disabled={!m.water.canUndo}
          onClick={() => a.undoWater()}
        >
          <Icon name="undo" />
          <span aria-hidden="true">Come up</span>
          <span className="oc-sr">Undo the last water</span>
        </button>
      </div>
      <div className="oc-track" style={{ height: DEPTH }}>
        <span className="oc-marine" aria-hidden="true" />
        <span className="oc-marine oc-marine2" aria-hidden="true" />
        <span className="oc-plankton oc-deep" style={{ top: -40, bottom: 0 }} aria-hidden="true" />
        <Bubbles list={BUBBLES} rise={430} />
        <svg className="oc-ruler" width="30" height={DEPTH + 4} viewBox={`0 0 30 ${DEPTH + 4}`} aria-hidden="true">
          <path
            d={
              `M2 1V${DEPTH + 1}` +
              Array.from({ length: 26 }, (_, i) => `M2 ${1 + (i * DEPTH) / 25}h${i % 5 ? 7 : 14}`).join('')
            }
          />
        </svg>
        <Pic className="oc-floor" src={floor} x={0} y={DEPTH - 96} w={390} h={340} />
        {marks.map((d) => {
          const on = ml >= d.at;
          const y = Math.round((DEPTH * (d.i + 1)) / FOUND.length);
          const isNext = d.i === nextUp;
          return (
            <div
              key={d.name}
              className={'oc-find' + (on ? ' is-found' : isNext ? ' is-next' : '')}
              data-find={d.name}
              style={{ top: y }}
            >
              {d.i < 4 ? (
                <span className="oc-find-art" aria-hidden="true">
                  <span className="oc-hover" style={{ animationDuration: 6 + d.i * 0.6 + 's' }}>
                    <Creature i={d.i} />
                  </span>
                </span>
              ) : (
                <span className="oc-find-art oc-chest" aria-hidden="true">
                  {on && <span className="oc-glow oc-glow-gold" />}
                  <img src={on ? chestOpen : chestShut} alt="" draggable={false} />
                  {Array.from({ length: 9 }, (_, k) => (
                    <i key={k} className="oc-coin" data-k={k} />
                  ))}
                </span>
              )}
              <p>
                {on ? <b>{d.name}</b> : isNext ? <b>{fmt(d.at - ml)} ml to</b> : null}
                <span>{isNext ? d.name.toLowerCase() : fmt(d.at) + ' ml'}</span>
              </p>
            </div>
          );
        })}
        <div className="oc-sub" style={{ transform: `translateY(${Math.round(f * DEPTH)}px)` }}>
          <svg className="oc-beam" viewBox="0 0 190 130" width="190" height="130" aria-hidden="true">
            <defs>
              <linearGradient id="oc-beam" x1="1" x2="0">
                <stop offset="0" stopColor="#fff4c8" stopOpacity=".34" />
                <stop offset="1" stopColor="#fff4c8" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M190 60L0 0V130L190 78Z M190 62L0 14V116L190 76Z M190 64L0 28V102L190 74Z" fill="url(#oc-beam)" />
            <path d="M190 62L0 14V116L190 76Z" fill="url(#oc-beam)" />
          </svg>
          <div className="oc-bob" role="img" aria-label="Your submarine">
            <Film name="sub" w={140} flip />
          </div>
          <span className="oc-trail" aria-hidden="true">
            <Bubbles list={TRAIL} rise={90} />
          </span>
        </div>
      </div>
      <div className="oc-adds" role="group" aria-label="Add water">
        {WATER_STEPS.map((n, i) => (
          <button
            key={n}
            type="button"
            data-add={n}
            aria-label={`Add ${n} ml`}
            style={{ width: SIZE[n], height: SIZE[n] }}
            onClick={() => add(n)}
          >
            <span
              className="oc-bb"
              style={{ fontSize: 17 + i, animationDuration: 4 + i * 0.6 + 's', animationDelay: -i + 's' }}
            >
              +{n}
            </span>
          </button>
        ))}
      </div>
      <WorldFoot />
    </section>
  );
}
