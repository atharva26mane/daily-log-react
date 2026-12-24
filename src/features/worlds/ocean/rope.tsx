// Zone 2: the anchor rope. Next, the to-do bubbles and today's entries hang on it; it is as long as the day is, and the
// anchor always sits at its end, next to "What happened next?".
import { Icon } from '../../../components/kit';
import { SayLine } from '../parts';
import { animateAll, useStage } from '../stage';
import type { WorldEntry, WorldProps } from '../types';
import type { TodoRow } from '../../../lib/home/p2';
import { Bubbles, Film, RopeStroke, type BubbleSpec } from './art';

const BUBBLES: readonly BubbleSpec[] = [
  [28, 7, 8, 2],
  [236, 8, 9, 4],
  [368, 9, 10.5, 5],
];

function Next({ m }: { m: WorldProps['m'] }) {
  const n = m.next;
  const drink = !n || n.kind === 'water' || n.kind === 'bottle';
  return (
    <section className="oc-next oc-glass" id="wd-next" aria-label="Next">
      <div className={'oc-next-top' + (n && n.what.length > 26 ? ' is-long' : '')}>
        <div className="oc-next-text">
          <p className="oc-when">
            {n
              ? 'Next, ' + (/^\d/.test(n.when) ? 'at ' : '') + n.when.charAt(0).toLowerCase() + n.when.slice(1)
              : 'Nothing more today'}
          </p>
          <h2>{n ? n.what : 'All set'}</h2>
        </div>
        {n?.primary && (
          <button type="button" id="wd-next-go" className="oc-go" onClick={(e) => n.primary!.run(e.currentTarget)}>
            {n.primary.label}
          </button>
        )}
      </div>
      {n && (
        <div className="oc-next-more">
          <p>{n.sub}</p>
          <button type="button" id="wd-next-more" onClick={(e) => n.secondary.run(e.currentTarget)}>
            {n.secondary.label}
          </button>
        </div>
      )}
      {drink && (
        <div className="oc-next-water">
          <span className="oc-bar" aria-hidden="true">
            <i style={{ transform: `scaleX(${m.water.f})` }} />
          </span>
          <span>{m.water.leftText}</span>
        </div>
      )}
    </section>
  );
}

function Todo({ t, i, a }: { t: TodoRow; i: number; a: WorldProps['a'] }) {
  const stage = useStage();
  const tick = (el: HTMLElement) => {
    animateAll(stage.current, `[data-id="${CSS.escape(t.id)}"] .oc-skin`, (n) =>
      n.animate(
        [{ scale: '1' }, { scale: '1.05 1.12', offset: 0.25 }, { scale: '.95 .9', offset: 0.5 }, { scale: '1' }],
        { duration: 620, easing: 'ease-out' },
      ),
    );
    a.tickTodo(t.id, el);
  };
  const side = t.late ? t.sub : t.time || (t.sub === 'To-do' ? 'Today' : t.sub);
  return (
    <li className={'oc-todo' + (t.done ? ' is-done' : '')} data-id={t.id}>
      <span
        className="oc-skin"
        style={{ animationDuration: 5 + (i % 3) + 's', animationDelay: -i * 1.4 + 's' }}
        aria-hidden="true"
      />
      <button
        type="button"
        className="td-check oc-check"
        role="checkbox"
        aria-checked={t.done}
        aria-label={t.text}
        onClick={(e) => tick(e.currentTarget)}
      >
        <span>{t.done && <Icon name="check" />}</span>
      </button>
      <button type="button" className="oc-todo-text" onClick={() => a.editTodo(t.id)}>
        <b>{t.text}</b>
        <span className={t.late ? 'is-late' : undefined}>{side}</span>
      </button>
    </li>
  );
}

function Entry({ e, a }: { e: WorldEntry; a: WorldProps['a'] }) {
  return (
    <li className="oc-entry">
      <i className="oc-float" aria-hidden="true" />
      <button type="button" data-entry={e.id} onClick={() => a.editEntry(e.id)}>
        <span>{e.time}</span>
        <b>{e.text}</b>
      </button>
    </li>
  );
}

export function Rope({ m, a }: WorldProps) {
  const { rows, earlier } = m.day;
  return (
    <div className="oc-rope" data-zone="rope">
      <span className="oc-plankton" style={{ top: 0, bottom: 0 }} aria-hidden="true" />
      <div className="oc-whale-lane" aria-hidden="true">
        <div className="oc-swim oc-whale">
          <div className="oc-bob">
            <Film name="whale" w={320} />
          </div>
        </div>
      </div>
      <Bubbles list={BUBBLES} rise={520} bottom={40} />
      <div className="oc-line" aria-hidden="true">
        <svg width="8" height="100%">
          <RopeStroke />
        </svg>
      </div>
      {m.show('next') && <Next m={m} />}
      {m.show('todos') && (
        <section className="oc-todos" aria-label="To do">
          <div className="oc-head">
            <h2>To do</h2>
            <button type="button" id="wd-todos-all" onClick={() => a.openTodos()}>
              {m.todos.rows.length ? m.todos.seeAll : 'Add a to-do'}
            </button>
          </div>
          {m.todos.rows.length ? (
            <ul>
              {m.todos.rows.map((t, i) => (
                <Todo key={t.id} t={t} i={i} a={a} />
              ))}
            </ul>
          ) : (
            <p className="oc-none">
              <span className="oc-skin" aria-hidden="true" />
              Nothing to do today
            </p>
          )}
        </section>
      )}
      {m.show('today') && (
        <section className="oc-day" aria-label="Your day">
          <h2>Your day on the rope</h2>
          <ol>
            {earlier > 0 && (
              <li className="oc-entry oc-early">
                <i className="oc-float" aria-hidden="true" />
                <i className="oc-float" aria-hidden="true" />
                <button type="button" id="wd-earlier" onClick={() => a.openToday()}>
                  <b>{earlier} earlier</b>
                </button>
              </li>
            )}
            {rows.map((e) => (
              <Entry key={e.id} e={e} a={a} />
            ))}
            {!rows.length && (
              <li className="oc-entry oc-empty">
                <i className="oc-float" aria-hidden="true" />
                <p>
                  <b>Nothing on the rope yet</b>
                  <span>What you log today hangs here, and the anchor goes deeper</span>
                </p>
              </li>
            )}
          </ol>
        </section>
      )}
      <div className="oc-end">
        <svg className="oc-anchor" viewBox="0 0 44 60" width="44" height="60" aria-hidden="true">
          <circle cx="22" cy="9" r="5.5" strokeWidth="4" />
          <path d="M22 16v36M12 23h20M5 38c2 9 9 14 17 14s15-5 17-14M5 38l-2 7M5 38l7 4M39 38l2 7M39 38l-7 4" />
        </svg>
        <SayLine a={a} className="oc-say oc-glass" />
      </div>
    </div>
  );
}
