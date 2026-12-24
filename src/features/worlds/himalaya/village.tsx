// The village: today's to-dos on washing lines above the terraces, then the ghat road with one milestone per entry.
import clothA from '../../../assets/worlds/himalaya/w3_clothA.webp';
import clothB from '../../../assets/worlds/himalaya/w3_clothB.webp';
import pin from '../../../assets/worlds/himalaya/w3_pin.webp';
import vill from '../../../assets/worlds/himalaya/w3_vill.webp';
import villLit from '../../../assets/worlds/himalaya/w3_vill_lit.webp';
import mistA from '../../../assets/worlds/himalaya/w1_mistA.webp';
import mistB from '../../../assets/worlds/himalaya/w1_mistB.webp';
import cloudB from '../../../assets/worlds/himalaya/w1_cloud_b.webp';
import roadTop from '../../../assets/worlds/himalaya/w3_road_top.webp';
import roadMid from '../../../assets/worlds/himalaya/w3_road_mid.webp';
import roadEnd from '../../../assets/worlds/himalaya/w3_road_end.webp';
import bus from '../../../assets/worlds/himalaya/w3_bus.webp';
import mile from '../../../assets/worlds/himalaya/w3_mile.webp';
import nearA from '../../../assets/worlds/himalaya/w1_nearA.webp';
import nearB from '../../../assets/worlds/himalaya/w1_nearB.webp';
import nearC from '../../../assets/worlds/himalaya/w1_nearC.webp';
import { Icon } from '../../../components/kit';
import type { TodoRow } from '../../../lib/home/p2';
import { SayLine } from '../parts';
import { Pic } from '../stage';
import type { WorldProps } from '../types';
import { busRun, midPieces, MID_H, roadHeight, stoneAt, TOP_H } from './ghat';

const SMOKE = [
  [176, 156],
  [229, 132],
  [320, 126],
];
const BIRDS = [
  [18, 8, 30, -6, 0.5],
  [14, 20, 30, -7.4, 0.44],
  [16, 0, 30, -8.8, 0.56],
];

/** A long to-do gets a line of its own, short ones hang in pairs. */
export function lines(rows: TodoRow[]): TodoRow[][] {
  const out: TodoRow[][] = [];
  for (const t of rows) {
    const last = out[out.length - 1];
    const wide = (r: TodoRow) => r.text.length > 24;
    if (last && last.length === 1 && !wide(last[0]) && !wide(t)) last.push(t);
    else out.push([t]);
  }
  return out;
}

function Rope() {
  return (
    <svg aria-hidden="true" viewBox="0 0 390 40" width="390" height="40" className="him-rope">
      <path d="M-4 6Q195 34 394 2" />
    </svg>
  );
}

function Cloth({ t, i, wide, a }: { t: TodoRow; i: number; wide: boolean; a: WorldProps['a'] }) {
  return (
    <li data-id={t.id} className={'him-cloth' + (wide ? ' is-wide' : '') + (t.done ? ' is-done' : '')}>
      <span
        className="him-sheet"
        style={{
          backgroundImage: `url(${i % 2 ? clothB : clothA})`,
          animationDuration: `${4.6 + (i % 4) * 0.5}s`,
          animationDelay: `-${i * 1.3}s`,
        }}
      >
        <img src={pin} alt="" className="him-pin" />
        <img src={pin} alt="" className="him-pin is-2" />
      </span>
      <button
        type="button"
        className="td-check"
        role="checkbox"
        aria-checked={t.done}
        aria-label={t.text}
        onClick={(e) => a.tickTodo(t.id, e.currentTarget)}
      >
        <span>{t.done && <Icon name="check" />}</span>
      </button>
      <button type="button" className="him-cloth-text" onClick={() => a.editTodo(t.id)}>
        <b>{t.text}</b>
        <span>{t.done || t.late ? t.sub : t.time || 'Today'}</span>
      </button>
    </li>
  );
}

export function Village({ m, a }: WorldProps) {
  const show = m.show('todos');
  const rows = m.todos.rows;
  let i = 0;
  return (
    <section className={'him-vill' + (show ? '' : ' is-bare')} data-zone aria-label={show ? 'To-dos' : undefined}>
      <Pic
        src={cloudB}
        x={0}
        y={30}
        w={220}
        h={100}
        className="him-cloud"
        style={{ animationDuration: '110s', animationDelay: '-50s' }}
      />
      <div className="him-vill-art" aria-hidden="true">
        <Pic src={vill} x={0} y={0} w={390} h={278} className="him-art" />
        <Pic src={villLit} x={0} y={0} w={390} h={278} className="him-lit" />
        <Pic src={mistA} x={-90} y={206} w={640} h={96} style={{ opacity: 0.4 }} />
        {SMOKE.map(([x, y], k) => (
          <div key={x} className="him-smoke" style={{ left: x, top: y }}>
            {[0, 1, 2].map((j) => (
              <i key={j} style={{ animationDelay: `-${j * 1.8 + k * 0.6}s` }} />
            ))}
          </div>
        ))}
        <div className="him-birds">
          {BIRDS.map(([w, t, s, d, f]) => (
            <svg
              key={d}
              viewBox="0 0 30 14"
              width={w}
              height={w * 0.47}
              style={{ top: t, animation: `him-fly ${s}s linear ${d}s infinite` }}
            >
              <path
                d="M1 3C6 1 11 4 15 9C19 4 24 1 29 3C24 3 19 7 15 12C11 7 6 3 1 3Z"
                fill="#fff"
                style={{ transformOrigin: '15px 9px', animation: `him-flap ${f}s ease-in-out infinite` }}
              />
            </svg>
          ))}
        </div>
      </div>
      {show && (
        <div className="him-todos">
          <div className="him-head">
            <h2>To do</h2>
            <button type="button" id="wd-todos-all" onClick={() => a.openTodos()}>
              {m.todos.seeAll}
            </button>
          </div>
          {rows.length ? (
            lines(rows).map((l) => (
              <ul className="him-line" key={l[0].id}>
                <Rope />
                {l.map((t) => (
                  <Cloth key={t.id} t={t} i={i++} wide={t.text.length > 24} a={a} />
                ))}
              </ul>
            ))
          ) : (
            <div className="him-line">
              <Rope />
              <div className="him-cloth is-wide">
                <span className="him-sheet" style={{ backgroundImage: `url(${clothA})` }}>
                  <img src={pin} alt="" className="him-pin" />
                  <img src={pin} alt="" className="him-pin is-2" />
                </span>
                <button type="button" className="him-cloth-text" onClick={() => a.openTodos()}>
                  <b>Nothing on the line</b>
                  <span>Tap to hang up a to-do</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

const TREES = [
  [nearA, 370, 0, 236, 0.478, 7.6],
  [nearC, 10, 6, 214, 0.533, 6.8],
  [nearB, 74, -8, 138, 0.4, 7.4],
  [nearC, 316, -8, 122, 0.533, 8.4],
] as const;

export function Road({ m, a }: WorldProps) {
  const show = m.show('today');
  const { rows, earlier } = m.day;
  const first = earlier > 0 ? 1 : 0;
  const mids = midPieces(rows.length + first);
  const run = busRun(mids);
  const h = roadHeight(mids);
  const place = (i: number) => {
    const { x, y } = stoneAt(i);
    return { left: x, top: y };
  };
  return (
    <section className="him-road" data-zone aria-label={show ? 'Your road today' : undefined}>
      {show && (
        <div className="him-ghat" style={{ height: h }}>
          <div aria-hidden="true">
            <Pic src={roadTop} x={0} y={0} w={390} h={TOP_H} className="him-art" />
            {Array.from({ length: mids }, (_, i) => (
              <Pic key={i} src={roadMid} x={0} y={TOP_H + MID_H * i} w={390} h={MID_H} className="him-art" />
            ))}
            <Pic src={roadEnd} x={0} y={TOP_H + MID_H * mids} w={390} h={208} className="him-art" />
            <style>{run.css}</style>
            <img
              src={bus}
              alt=""
              className="him-bus him-art"
              style={{ transform: run.rest, animation: `${run.name} ${run.seconds}s linear -6s infinite` }}
            />
          </div>
          <h2>Your road today</h2>
          {first > 0 && (
            <button type="button" id="wd-earlier" className="him-stone" style={place(0)} onClick={() => a.openToday()}>
              <span className="him-mile" style={{ backgroundImage: `url(${mile})` }}>
                <b>{earlier}</b>
              </span>
              <span className="him-what">
                <span>{earlier} earlier</span>
              </span>
            </button>
          )}
          {rows.map((e, i) => {
            const [t, half] = e.time.split(' ');
            return (
              <button
                type="button"
                key={e.id}
                data-entry={e.id}
                className="him-stone"
                style={place(i + first)}
                onClick={() => a.editEntry(e.id)}
              >
                <span className="him-mile" style={{ backgroundImage: `url(${mile})` }}>
                  <b>{t}</b>
                  <i>{half}</i>
                </span>
                <span className={'him-what' + (e.text.length > 40 ? ' is-long' : '')}>
                  <span>{e.text}</span>
                </span>
              </button>
            );
          })}
          {!rows.length && (
            <div className="him-stone" style={place(0)}>
              <span className="him-mile" style={{ backgroundImage: `url(${mile})` }}>
                <b>0</b>
              </span>
              <span className="him-what">
                <span>The road starts here. Write the first thing below</span>
              </span>
            </div>
          )}
        </div>
      )}
      <div className="him-say">
        <div aria-hidden="true" className="him-trees">
          {TREES.map(([src, x, b, th, r, s], i) => (
            <Pic
              key={i}
              src={src}
              x={Math.round(x - (th * r) / 2)}
              y={b - th}
              w={Math.round(th * r)}
              h={th}
              t={x}
              a={3.4}
              className="him-tree him-art"
              style={{ animationDuration: s + 's', animationDelay: `-${i}s` }}
            />
          ))}
          <Pic src={mistB} x={-90} y={-78} w={640} h={120} style={{ opacity: 0.6 }} />
        </div>
        <SayLine a={a} />
      </div>
    </section>
  );
}
