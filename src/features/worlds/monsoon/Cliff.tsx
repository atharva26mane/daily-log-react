// The wet cliff: to-dos written on a fogged train window, then today coming down with the waterfall. Both lists can be
// short or long: the rock and the fall are as long as the zone.
import { SayLine } from '../parts';
import { Pic } from '../stage';
import type { WorldProps } from '../types';
import grass from '../../../assets/worlds/monsoon/w5_grass.webp';
import { Board } from './Board';
import { Rain, Spray, Stack } from './bits';

function Todos({ m, a }: WorldProps) {
  const rows = m.todos.rows;
  return (
    <div className="mg-todos">
      <h2 className="mg-h">To do</h2>
      {rows.length ? (
        <ul className="mg-window">
          {rows.map((t) => (
            <li key={t.id} data-id={t.id} className={'mg-pane' + (t.done ? ' is-done' : '')}>
              <button
                type="button"
                role="checkbox"
                aria-checked={t.done}
                aria-label={t.text}
                className="td-check mg-check"
                onClick={(e) => a.tickTodo(t.id, e.currentTarget)}
              >
                <svg aria-hidden="true" viewBox="0 0 40 40" width="38" height="38" fill="none" stroke="currentColor">
                  <path d="M27 5C16 1 5 8 4 20s9 17 18 15 15-10 13-19S26 4 18 6" />
                  {t.done && <path className="mg-tick" d="M12 20c3 3 4 5 6 8C22 18 28 10 37 4" />}
                </svg>
              </button>
              <button type="button" className="mg-todo" onClick={() => a.editTodo(t.id)}>
                <span className="mg-todo-t">{t.text}</span>
                {t.late && <span className="mg-late">{t.sub}</span>}
              </button>
              {t.time && <span className="mg-time">{t.time}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="mg-window">
          <p className="mg-pane mg-pane-empty">Nothing to do today, just the view</p>
        </div>
      )}
      <button type="button" id="wd-todos-all" className="mg-link" onClick={() => a.openTodos()}>
        {rows.length ? m.todos.seeAll : 'Add a to-do'}
      </button>
    </div>
  );
}

function Day({ m, a }: WorldProps) {
  const { rows, earlier } = m.day;
  return (
    <div className="mg-day">
      <h2 className="mg-h">Your day comes down</h2>
      {earlier > 0 && (
        <button type="button" id="wd-earlier" className="mg-link mg-earlier" onClick={() => a.openToday()}>
          {earlier} earlier today
        </button>
      )}
      {rows.length ? (
        <ol className="mg-list">
          {rows.map((e) => (
            <li key={e.id}>
              <button type="button" className="mg-entry" data-entry={e.id} onClick={() => a.editEntry(e.id)}>
                <span className="mg-entry-time">
                  <i style={{ background: e.color }} aria-hidden="true" />
                  {e.time}
                </span>
                <span className="mg-entry-text">{e.text}</span>
              </button>
              <span className="mg-ledge" aria-hidden="true">
                <Pic src={grass} x={0} y={-22} w={330} h={55} />
              </span>
              <Spray />
            </li>
          ))}
        </ol>
      ) : (
        <div className="mg-none">
          <p>Only water so far</p>
          <p>Eat, drink or do something and it comes down here</p>
        </div>
      )}
    </div>
  );
}

export function Cliff({ m, a }: WorldProps) {
  return (
    <section className="mg-cliff" data-zone="cliff">
      <Stack art="cliff" n={7} />
      <div className="mg-cliff-shade" aria-hidden="true" />
      <div className="mg-bigfall" aria-hidden="true">
        <i />
        <i />
      </div>
      <div className="mg-rainbox" aria-hidden="true">
        <Rain className="mg-rain-soft" />
      </div>
      {m.show('next') && <Board m={m} />}
      {m.show('todos') && <Todos m={m} a={a} />}
      {m.show('today') && <Day m={m} a={a} />}
      <SayLine a={a} className="mg-say" />
      <Spray n={4} />
    </section>
  );
}
