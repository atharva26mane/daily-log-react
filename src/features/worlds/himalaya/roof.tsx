// The rooftop: the kite climbs with today's water, the thread reels on the wall add to it.
import { useEffect, useRef } from 'react';
import cloudA from '../../../assets/worlds/himalaya/w1_cloud_a.webp';
import cloudB from '../../../assets/worlds/himalaya/w1_cloud_b.webp';
import kite from '../../../assets/worlds/himalaya/w3_kite.webp';
import reel0 from '../../../assets/worlds/himalaya/w3_firki0.webp';
import reel1 from '../../../assets/worlds/himalaya/w3_firki1.webp';
import reel2 from '../../../assets/worlds/himalaya/w3_firki2.webp';
import reel3 from '../../../assets/worlds/himalaya/w3_firki3.webp';
import town from '../../../assets/worlds/himalaya/w3_town.webp';
import townLit from '../../../assets/worlds/himalaya/w3_town_lit.webp';
import wall from '../../../assets/worlds/himalaya/w3_wall.webp';
import { Icon } from '../../../components/kit';
import { WorldFoot } from '../parts';
import { animateAll, gust, Pic, useCount, useStage } from '../stage';
import { WATER_STEPS, type WorldProps } from '../types';

const REELS = [
  [reel0, 4, 82],
  [reel1, 90, 88],
  [reel2, 182, 98],
  [reel3, 284, 104],
] as const;
/** the boy's hand, and how high the kite is at 0 and at the goal */
const HAND = { x: 225, y: 513 };
const LOW = 0.14;
const CLIMB = 0.55;
const FAR = [
  [60, 214, 26, 6, 200],
  [150, 256, 18, 5, 80],
  [362, 268, 15, 7, 300],
];
/** friends' kites that join when the goal is reached */
const PARTY = [
  [196, 236, 30, 6.4, 120],
  [106, 292, 24, 5.4, 40],
  [262, 300, 20, 7.2, 240],
];

export function Roof({ m, a }: WorldProps) {
  const stage = useStage();
  const w = m.water;
  const shown = useCount(w.ml);
  const up = LOW + w.f * CLIMB;
  const before = useRef(w.ml);
  // any change of the water, from any place, pulls the thread
  useEffect(() => {
    const old = before.current;
    before.current = w.ml;
    if (old === w.ml) return;
    gust(stage.current);
    const loop = old < w.goal && w.ml >= w.goal;
    animateAll(stage.current, '[data-k]', (n) =>
      n.animate(
        loop
          ? [
              { rotate: '0deg' },
              { rotate: '-380deg', offset: 0.45 },
              { rotate: '-700deg', offset: 0.8 },
              { rotate: '-720deg' },
            ]
          : [{ rotate: '0deg' }, { rotate: '-20deg' }, { rotate: '16deg' }, { rotate: '-8deg' }, { rotate: '0deg' }],
        { duration: loop ? 2800 : 1900, easing: 'ease-in-out' },
      ),
    );
  }, [w.ml, w.goal, stage]);
  const spin = (el: HTMLElement) =>
    animateAll(el, 'img', (n) =>
      n.animate(
        [
          { transform: 'none' },
          { transform: 'translateY(-7px) rotate(-9deg)' },
          { transform: 'translateY(0) rotate(6deg)' },
          { transform: 'none' },
        ],
        { duration: 520, easing: 'ease-out' },
      ),
    );
  const over = w.ml - w.goal;
  return (
    <section className="him-roof" data-zone aria-label="Water today">
      <div className="him-roof-sky" aria-hidden="true">
        <Pic
          src={cloudA}
          x={0}
          y={130}
          w={260}
          h={138}
          className="him-cloud"
          style={{ animationDuration: '130s', animationDelay: '-30s' }}
        />
        <Pic
          src={cloudB}
          x={0}
          y={40}
          w={220}
          h={100}
          className="him-cloud"
          style={{ animationDuration: '100s', animationDelay: '-80s' }}
        />
        {[...FAR, ...(w.reached ? PARTY : [])].map(([x, y, s, d, hue]) => (
          <Pic
            key={x}
            src={kite}
            x={x}
            y={y}
            w={s}
            h={Math.round(s * 1.2)}
            className="him-small"
            style={{ animationDuration: d + 's', filter: `hue-rotate(${hue}deg)` }}
          />
        ))}
      </div>
      <Pic src={town} x={0} y={240} w={390} h={474} className="him-art" />
      <Pic src={townLit} x={0} y={240} w={390} h={474} className="him-lit" />
      {w.reached && (
        <div className="him-pole" aria-hidden="true">
          <span className="him-fly him-green" />
        </div>
      )}
      <div
        className="him-thread"
        aria-hidden="true"
        style={{ left: HAND.x, top: HAND.y - 500, transform: `scaleY(${up.toFixed(3)})` }}
      >
        <svg viewBox="0 0 110 500" width="110" height="500">
          <path d="M0 500Q84 300 84 0" />
        </svg>
      </div>
      <div
        className="him-kite"
        aria-hidden="true"
        style={{ left: HAND.x + 28, top: HAND.y - 61, transform: `translateY(${-Math.round(500 * up)}px)` }}
      >
        <div data-k="1">
          <img src={kite} alt="" />
        </div>
      </div>
      <div className="him-num">
        <h2 id="wd-ml" className={String(Math.abs(Math.round(shown))).length >= 7 ? 'is-long' : undefined}>
          {shown.toLocaleString('en-IN')}
        </h2>
        <p id="wd-left">
          {!w.reached
            ? `ml today. ${w.left.toLocaleString('en-IN')} more and the kite is at the top`
            : `ml today. Goal reached${over > 0 ? `, ${over.toLocaleString('en-IN')} ml over` : ', your flag is flying'}`}
        </p>
        <button
          type="button"
          id="wd-undo"
          aria-label="Undo last water"
          disabled={!w.canUndo}
          onClick={() => a.undoWater()}
        >
          <Icon name="undo" />
          Wind back
        </button>
      </div>
      <div className="him-wall">
        <Pic src={wall} x={0} y={0} w={390} h={210} className="him-art" />
        {REELS.map(([src, x, rw], i) => (
          <button
            type="button"
            key={x}
            className="him-reel"
            data-add={WATER_STEPS[i]}
            aria-label={`Add ${WATER_STEPS[i]} ml`}
            style={{ left: x, width: rw }}
            onClick={(e) => {
              spin(e.currentTarget);
              a.addWater(WATER_STEPS[i]);
            }}
          >
            <img src={src} alt="" width={rw} height={Math.round((rw * 120) / 220)} />
            <b>+{WATER_STEPS[i]}</b>
          </button>
        ))}
        <WorldFoot />
      </div>
    </section>
  );
}
