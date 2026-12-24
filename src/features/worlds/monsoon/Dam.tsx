// The dam: its level is today's water against the person's own goal. The rain clouds above it add water; at the goal
// the gates open and a rainbow stands over the wall.
import cb0 from '../../../assets/worlds/monsoon/w5_cb0.webp';
import cb1 from '../../../assets/worlds/monsoon/w5_cb1.webp';
import dam from '../../../assets/worlds/monsoon/w5_dam.webp';
import gate from '../../../assets/worlds/monsoon/w5_gate.webp';
import hills from '../../../assets/worlds/monsoon/w5_hills.webp';
import mistA from '../../../assets/worlds/monsoon/w1_mistA.webp';
import sea from '../../../assets/worlds/monsoon/w1_sea.webp';
import { WorldFoot } from '../parts';
import { animateAll, Pic, useCount, useStage } from '../stage';
import { WATER_STEPS, type WorldProps } from '../types';
import { Mark, Rings, vars } from './bits';

/** The crest of the wall inside the zone; the level runs from EMPTY to FULL below it. */
const CREST = 290;
const EMPTY = 356;
const FULL = 96;
const CLOUDS = [
  { x: 2, w: 86 },
  { x: 84, w: 94 },
  { x: 174, w: 102 },
  { x: 270, w: 118 },
];
const WAVE = 'M0 9 ' + Array.from({ length: 9 }, () => 'q16.250 -7 32.500 0t32.500 0').join(' ');
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

export function Dam({ m, a }: WorldProps) {
  const stage = useStage();
  const shown = useCount(m.water.ml);
  const { f, goal, reached, ml } = m.water;
  const over = ml - goal;
  const pour = (n: number) => {
    a.addWater(n);
    animateAll(stage.current, `.mg-cloud[data-add="${n}"]`, (c) =>
      c.animate(
        [{ scale: '1 1' }, { scale: '1.12 .84', offset: 0.2 }, { scale: '.95 1.08', offset: 0.5 }, { scale: '1 1' }],
        { duration: 900, easing: 'ease-out' },
      ),
    );
    animateAll(stage.current, `[data-pour="${n}"]`, (c) =>
      c.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], {
        duration: 1900,
      }),
    );
  };
  return (
    <section className="mg-dam" data-zone="dam" aria-label="Water today" style={vars({ '--crest': CREST + 'px' })}>
      <div className="mg-dam-back" aria-hidden="true">
        <Pic src={hills} x={0} y={40} w={390} h={380} style={{ transform: 'scaleX(-1)' }} />
        <Pic className="mg-mist mg-m1" src={mistA} x={-110} y={150} w={660} h={130} />
        <div className="mg-tint" />
      </div>
      <div className="mg-bow mg-bow-dam" aria-hidden="true">
        <i />
      </div>
      <div className="mg-wall" aria-hidden="true">
        <div className="mg-pouring">
          <i />
        </div>
        <div className="mg-gates">
          {[0, 1, 2, 3, 4].map((i) => (
            <Pic key={i} src={gate} x={58 + i * 59} y={0} w={40} h={48} />
          ))}
        </div>
        <Pic className="mg-damwall" src={dam} x={0} y={0} w={390} h={410} />
      </div>
      <div className="mg-lake" aria-hidden="true">
        <div className="mg-level" style={{ transform: `translateY(${Math.round(EMPTY - f * (EMPTY - FULL))}px)` }}>
          <svg viewBox="0 0 520 16" width="520" height="16" className="mg-wave mg-wave-b">
            <path d={WAVE + 'V16H0z'} />
          </svg>
          <div className="mg-deep" />
          <Pic className="mg-sea" src={sea} x={-20} y={2} w={430} h={470} />
          <svg viewBox="0 0 520 16" width="520" height="16" className="mg-wave mg-wave-f">
            <path d={WAVE} />
          </svg>
          <Rings n={7} h={200} seed={5} />
        </div>
      </div>
      <ul className="mg-marks" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((k) => (
          <li key={k} className={f >= k / 5 ? 'is-in' : ''} style={{ top: EMPTY - ((EMPTY - FULL) * k) / 5 }}>
            {fmt((goal * k) / 5)}
          </li>
        ))}
      </ul>
      {reached && (
        <div className="mg-goalspray" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((k) => (
            <i
              key={k}
              style={vars({
                '--x': (k % 2 ? 12 : -12) + 'px',
                left: 26 + k * 59,
                animationDuration: 2.2 + k * 0.17 + 's',
                animationDelay: -k * 0.5 + 's',
              })}
            />
          ))}
        </div>
      )}
      <div className="mg-ml">
        <h2 id="wd-ml" className={fmt(shown).length > 6 ? 'is-long' : ''}>
          {fmt(shown)}
        </h2>
        <p id="wd-left">
          {reached
            ? over > 0
              ? 'ml. Goal reached, ' + fmt(over) + ' ml over'
              : 'ml. Goal reached, gates open'
            : 'ml today. ' + m.water.leftText}
        </p>
      </div>
      <button
        type="button"
        id="wd-undo"
        className="mg-undo"
        aria-label="Undo the last water"
        disabled={!m.water.canUndo}
        onClick={() => a.undoWater()}
      >
        <Mark name="undo" size={20} />
        Undo
      </button>
      {WATER_STEPS.map((n, i) => {
        const { x, w } = CLOUDS[i];
        const h = Math.round((w * 170) / 260);
        const y = CREST - 118 + Math.floor((118 - w) / 3);
        return (
          <div key={n}>
            <div
              className="mg-pour"
              data-pour={n}
              aria-hidden="true"
              style={{ left: x + 12, top: y + h - 14, width: w - 22 }}
            >
              <i />
            </div>
            <button
              type="button"
              className="mg-cloud"
              data-add={n}
              aria-label={'Add ' + n + ' ml'}
              style={{ left: x, top: y, width: w, height: h }}
              onClick={() => pour(n)}
            >
              <span className="mg-bob" style={{ animationDelay: -i * 1.3 + 's' }}>
                <Pic src={i % 2 ? cb1 : cb0} x={0} y={0} w={w} h={h} />
                <b style={{ fontSize: 20 + i }}>+{n}</b>
              </span>
            </button>
          </div>
        );
      })}
      <WorldFoot />
    </section>
  );
}
