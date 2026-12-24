// Zone 2: the lava runs down into the earth. Next, the to-dos, then today's entries float on the lava. The page grows
// with them: the stretch in the middle (midB, a piece and its mirror) gets longer, the ends stay as painted.
import { useCallback, useLayoutEffect, useRef } from 'react';
import top from '../../../assets/worlds/volcano/w2_top.webp';
import midA from '../../../assets/worlds/volcano/w2_midA.webp';
import midB from '../../../assets/worlds/volcano/w2_midB.webp';
import midC from '../../../assets/worlds/volcano/w2_midC.webp';
import maskA from '../../../assets/worlds/volcano/w2_maskA.webp';
import maskB from '../../../assets/worlds/volcano/w2_maskB.webp';
import maskC from '../../../assets/worlds/volcano/w2_maskC.webp';
import plate from '../../../assets/worlds/volcano/w2_plate.webp';
import tag from '../../../assets/worlds/volcano/w2_tag.webp';
import nav from '../../../assets/worlds/volcano/w2_nav.webp';
import { Icon } from '../../../components/kit';
import type { TodoRow } from '../../../lib/home/p2';
import { SayLine } from '../parts';
import { animateAll, DESIGN_W, Pic, useStage } from '../stage';
import type { WorldEntry, WorldProps } from '../types';
import { Embers, LavaFlow, type Ember } from './art';

/** Heights at 390 px: the painted start, one piece of the stretch, the painted end (cauldron). */
const START = 545;
const PIECE = 155;
const END = 423;
/** Middle of the lava in the start (from y 300) and in the end, every 20 px. */
const LAVA_START = [330, 323, 315, 304, 294, 279, 270, 249, 233, 217, 196, 200, 214, 217];
const LAVA_END = [251, 253, 252, 245, 238, 228];
const at = (list: readonly number[], v: number) => {
  const i = Math.max(0, Math.min(list.length - 1.001, v / 20));
  const k = Math.floor(i);
  return list[k] + (list[k + 1] - list[k]) * (i - k);
};
/** Pieces in a stretch this long: odd, so it ends where the painted end begins. */
const pieces = (deep: number) => Math.max(1, Math.round((deep / PIECE - 1) / 2) * 2 + 1);
function lavaX(y: number, deep: number): number {
  if (y < START) return at(LAVA_START, y - 300);
  if (y > START + deep) return at(LAVA_END, y - START - deep);
  return 234.5 - 16.5 * Math.cos((Math.PI * pieces(deep) * (y - START)) / deep);
}

const SPARKS: readonly Ember[] = [
  [92, -170, 3, 24, 190, 6.4, 1],
  [140, -190, 4, -20, 230, 5.2, 3],
  [188, -176, 3, 30, 250, 7.4, 5],
  [236, -196, 4, 48, 200, 6, 2],
  [282, -172, 3, -30, 170, 8, 6],
];

function Next({ m }: { m: WorldProps['m'] }) {
  const n = m.next;
  const drink = !n || n.kind === 'water' || n.kind === 'bottle';
  return (
    <section className="vo-next" id="wd-next" aria-label="Next" style={{ borderImageSource: `url(${plate})` }}>
      <div className={'vo-next-top' + (n && n.what.length > 26 ? ' is-long' : '')}>
        <div className="vo-next-text">
          <p className="vo-when">
            {n
              ? 'Next, ' + (/^\d/.test(n.when) ? 'at ' : '') + n.when.charAt(0).toLowerCase() + n.when.slice(1)
              : 'Nothing more today'}
          </p>
          <h2>{n ? n.what : 'All set'}</h2>
        </div>
        {n?.primary && (
          <button
            type="button"
            id="wd-next-go"
            className="vo-hot vo-go"
            onClick={(e) => n.primary!.run(e.currentTarget)}
          >
            {n.primary.label}
          </button>
        )}
      </div>
      {drink && (
        <div className="vo-next-water">
          <span className="vo-bar" aria-hidden="true">
            <i style={{ transform: `scaleX(${m.water.f})` }} />
          </span>
          <span>{m.water.leftText}</span>
        </div>
      )}
      {n && (
        <div className="vo-next-more">
          <p>{n.sub}</p>
          <button type="button" id="wd-next-more" onClick={(e) => n.secondary.run(e.currentTarget)}>
            {n.secondary.label}
          </button>
        </div>
      )}
    </section>
  );
}

function Todo({ t, a }: { t: TodoRow; a: WorldProps['a'] }) {
  const stage = useStage();
  const tick = (el: HTMLElement) => {
    animateAll(stage.current, `[data-id="${CSS.escape(t.id)}"]`, (n) =>
      n.animate(
        [{ rotate: '0deg' }, { rotate: '-3deg' }, { rotate: '2.4deg' }, { rotate: '-1.2deg' }, { rotate: '0deg' }],
        { duration: 900, easing: 'ease-out' },
      ),
    );
    a.tickTodo(t.id, el);
  };
  const side = t.late ? t.sub : t.time || (t.sub === 'To-do' ? 'Today' : t.sub);
  return (
    <li className={'vo-todo' + (t.done ? ' is-done' : '')} data-id={t.id} style={{ borderImageSource: `url(${tag})` }}>
      <button
        type="button"
        className="td-check vo-check"
        role="checkbox"
        aria-checked={t.done}
        aria-label={t.text}
        onClick={(e) => tick(e.currentTarget)}
      >
        <span className={t.done ? 'vo-hot' : undefined}>{t.done && <Icon name="check" />}</span>
      </button>
      <button type="button" className="vo-todo-text" onClick={() => a.editTodo(t.id)}>
        <b>{t.text}</b>
        <span className={t.late ? 'is-late' : undefined}>{side}</span>
      </button>
    </li>
  );
}

function Entry({ e, i, a }: { e: WorldEntry; i: number; a: WorldProps['a'] }) {
  return (
    <li className="vo-entry">
      <button type="button" data-entry={e.id} onClick={() => a.editEntry(e.id)}>
        <Tag i={i} text={e.time} />
        <b>{e.text}</b>
      </button>
    </li>
  );
}
function Tag({ i, text }: { i: number; text: string }) {
  return (
    <span
      className="vo-tag"
      style={{ backgroundImage: `url(${tag})`, animationDuration: 3.6 + (i % 4) * 0.5 + 's', animationDelay: -i + 's' }}
    >
      {text}
    </span>
  );
}

export function Earth({ m, a }: WorldProps) {
  const { rows, earlier } = m.day;
  const box = useRef<HTMLDivElement>(null);
  // the painting follows the page: how many pieces the stretch has, and where the lava is behind each time tag
  const fit = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const z = r.width / DESIGN_W;
    if (!z) return;
    const deep = r.height / z - START - END;
    el.style.setProperty('--tile', (2 * deep) / pieces(deep) + 'px');
    el.querySelectorAll<HTMLElement>('.vo-entry').forEach((n) => {
      const b = n.getBoundingClientRect();
      n.style.setProperty('--x', Math.round(lavaX((b.top + b.height / 2 - r.top) / z, deep)) + 'px');
    });
  }, []);
  useLayoutEffect(fit);
  useLayoutEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [fit]);
  return (
    <div className="vo-earth" data-zone="earth" ref={box}>
      <div className="vo-rock" aria-hidden="true">
        <Pic src={midA} x={0} y={0} w={390} h={START} />
        <span className="vo-deep" style={{ backgroundImage: `url(${midB})` }} />
        <Pic className="vo-end" src={midC} x={0} y={0} w={390} h={END} />
        <LavaFlow mask={maskA} className="vo-lava-a" />
        <LavaFlow mask={maskB} className="vo-lava-b" />
        <LavaFlow mask={maskC} className="vo-lava-c" />
        <Pic className="vo-grass" src={top} x={0} y={-392} w={390} h={500} />
        <span className="vo-pool vo-breath" />
        <span className="vo-end-embers">
          <Embers list={SPARKS} />
        </span>
      </div>
      {m.show('next') && <Next m={m} />}
      {m.show('todos') && (
        <section className={'vo-todos' + (m.show('next') ? '' : ' is-first')} aria-label="To do">
          <div className="vo-head">
            <h2>To do</h2>
            <button type="button" id="wd-todos-all" onClick={() => a.openTodos()}>
              {m.todos.rows.length ? m.todos.seeAll : 'Add a to-do'}
            </button>
          </div>
          {m.todos.rows.length ? (
            <ul>
              {m.todos.rows.map((t) => (
                <Todo key={t.id} t={t} a={a} />
              ))}
            </ul>
          ) : (
            <p className="vo-none" style={{ borderImageSource: `url(${tag})` }}>
              Nothing to do today
            </p>
          )}
        </section>
      )}
      {m.show('today') && (
        <section className={'vo-day' + (m.show('todos') ? '' : ' is-first')} aria-label="Your day">
          <h2>Your day so far</h2>
          <ol>
            {earlier > 0 && (
              <li className="vo-entry">
                <button type="button" id="wd-earlier" onClick={() => a.openToday()}>
                  <span className="vo-tag vo-more" style={{ backgroundImage: `url(${tag})` }} aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <b>{earlier} earlier</b>
                </button>
              </li>
            )}
            {rows.map((e, i) => (
              <Entry key={e.id} e={e} i={i} a={a} />
            ))}
            {!rows.length && (
              <li className="vo-entry vo-empty">
                <div>
                  <Tag i={0} text="Now" />
                  <p>
                    <b>The lava is still clear</b>
                    <span>What you log today floats here</span>
                  </p>
                </div>
              </li>
            )}
          </ol>
        </section>
      )}
      <div className="vo-say-row" style={{ backgroundImage: `url(${nav})` }}>
        <SayLine a={a} className="vo-say" />
      </div>
    </div>
  );
}
