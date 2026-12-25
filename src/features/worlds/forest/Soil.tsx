import { useLayoutEffect, useRef } from 'react';
import { Icon } from '../../../components/kit';
import { SayLine } from '../parts';
import { DESIGN_W, Pic } from '../stage';
import type { WorldModel, WorldProps } from '../types';
import { ROOT_FROM, art, rootX } from './art';

/** "Next, at 3:15 pm, in 42 min" / "Due now". An untimed to-do has no real time. */
function nextLine(n: NonNullable<WorldModel['next']>): string {
  if (n.kind === 'todo' && n.when.startsWith('12:00\u00a0am')) return 'Next';
  return /^\d/.test(n.when) ? 'Next, at ' + n.when : n.when;
}

export function Soil({ m, a }: WorldProps) {
  const zone = useRef<HTMLElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const tail = useRef<HTMLImageElement>(null);
  // The root is as long as the day: it ends at the "now" ring, and every ring sits on it, whatever the texts' heights.
  useLayoutEffect(() => {
    const z = zone.current;
    if (!z) return;
    const fit = () => {
      const box = z.getBoundingClientRect();
      if (!box.width) return;
      const k = box.width / DESIGN_W;
      let end = 0;
      z.querySelectorAll<HTMLElement>('[data-ring]').forEach((d) => {
        const r = d.parentElement!.getBoundingClientRect();
        const y = (r.top - box.top) / k + (d.dataset.ring === 'now' ? r.height / k / 2 : 18);
        d.style.left = rootX(y) + 'px';
        if (d.dataset.ring === 'now') end = y;
      });
      if (root.current) root.current.style.height = Math.max(0, end - ROOT_FROM) + 'px';
      if (tail.current) {
        tail.current.style.top = end + 'px';
        tail.current.style.left = rootX(end) - 39 + 'px';
      }
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(z);
    return () => ro.disconnect();
  });

  const { next, water, todos, day } = m;
  return (
    <section className="fo-soil" data-zone="" ref={zone} aria-label="Today">
      <div className="fo-art" aria-hidden="true">
        <div className="fo-dirt" style={{ backgroundImage: `url(${art('soilMid')})` }} />
        <Pic className="fo-dirt-end" src={art('soilEnd')} x={0} y={0} w={390} h={455} />
        <div className="fo-root" ref={root} style={{ backgroundImage: `url(${art('root')})` }} />
        <img ref={tail} className="wd-pic fo-tail" src={art('rootTail')} alt="" />
        <Pic src={art('soilTop')} x={0} y={0} w={390} h={400} />
        <div className="fo-dim" />
        <Pic src={art('w1_floor')} x={-5} y={-98} w={400} h={150} />
        <div className="fo-snowcap" style={{ maskImage: `url(${art('w1_floor')})`, WebkitMaskImage: `url(${art('w1_floor')})` }} />
        <Pic src={art('w1_fernA')} x={-54} y={-106} w={170} h={137} t={10} a={6} style={{ transformOrigin: '50% 96%', animation: 'fo-fern 5.5s ease-in-out infinite' }} />
        <Pic src={art('w1_fernB')} x={286} y={-92} w={150} h={115} t={340} a={6} style={{ transformOrigin: '50% 96%', animation: 'fo-fern 6.4s ease-in-out -2s infinite' }} />
      </div>
      <div className={'fo-under' + (m.show('next') ? '' : ' fo-nonext')}>
        {m.show('next') && (
          <section className="fo-next" id="wd-next" aria-label="Next">
            <p className="fo-when">{next ? nextLine(next) : 'Nothing else is planned for today.'}</p>
            <div className={'fo-next-top' + (next && next.what.length > 30 ? ' fo-next-long' : '')}>
              <div className="fo-next-text">
                <h2>{next ? next.what : 'All set'}</h2>
                {next && next.kind !== 'water' && next.sub && <p className="fo-sub">{next.sub}</p>}
              </div>
              {next?.primary && (
                <button type="button" id="wd-next-go" onClick={(e) => next.primary?.run(e.currentTarget)}>
                  {next.primary.label}
                </button>
              )}
            </div>
            <div className="fo-bar" aria-hidden="true">
              <i style={{ transform: `scaleX(${water.f})` }} />
            </div>
            <div className="fo-next-foot">
              <span>{water.text} ml today</span>
              {next ? (
                <button type="button" id="wd-next-more" onClick={(e) => next.secondary.run(e.currentTarget)}>
                  {next.secondary.label}
                </button>
              ) : (
                <span>{water.leftText}</span>
              )}
            </div>
          </section>
        )}
        {m.show('todos') && (
          <section className="fo-block" aria-label="To do">
            <div className="fo-head">
              <h2>To do</h2>
              <button type="button" id="wd-todos-all" onClick={() => a.openTodos()}>
                {todos.rows.length ? todos.seeAll : 'Add a to-do'}
              </button>
            </div>
            {todos.rows.length ? (
              <ul>
                {todos.rows.map((t) => (
                  <li key={t.id} className="fo-todo" data-id={t.id} data-done={t.done ? '1' : undefined}>
                    <button
                      type="button"
                      className="td-check"
                      role="checkbox"
                      aria-checked={t.done}
                      aria-label={(t.done ? 'Not done yet: ' : 'Mark done: ') + t.text}
                      onClick={(e) => a.tickTodo(t.id, e.currentTarget)}
                    >
                      <span>{t.done && <Icon name="check" />}</span>
                    </button>
                    <button type="button" className="fo-todo-text" onClick={() => a.editTodo(t.id)}>
                      <span className="fo-todo-name">{t.text}</span>
                      {(t.late || t.sub === 'Every day') && <span className={t.late ? 'fo-late' : 'fo-quiet'}>{t.sub}</span>}
                    </button>
                    {t.time && !t.late && <span className="fo-time">{t.time}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="fo-empty">Nothing to do today. Listen to the trees.</p>
            )}
          </section>
        )}
        <section className="fo-day" aria-label="Your day">
          {m.show('today') && (
            <div className="fo-block">
              <div className="fo-head">
                <h2>Your day grows down</h2>
              </div>
              {day.earlier > 0 && (
                <div className="fo-entry fo-more">
                  <i className="fo-ring" data-ring="" aria-hidden="true" />
                  <button type="button" id="wd-earlier" onClick={() => a.openToday()}>
                    {day.earlier} earlier today
                  </button>
                </div>
              )}
              {day.rows.map((e) => (
                <div key={e.id} className="fo-entry">
                  <i className="fo-ring" data-ring="" aria-hidden="true" style={{ borderColor: e.color }} />
                  <button type="button" data-entry={e.id} onClick={() => a.editEntry(e.id)}>
                    <span className="fo-at">{e.time}</span>
                    <span className="fo-what">{e.text}</span>
                  </button>
                </div>
              ))}
              {!day.rows.length && <p className="fo-empty">Nothing here yet. The root grows with every line you add.</p>}
            </div>
          )}
          <div className="fo-now">
            <i className="fo-ring fo-ring-now" data-ring="now" aria-hidden="true" />
            <SayLine a={a} />
          </div>
        </section>
      </div>
    </section>
  );
}
