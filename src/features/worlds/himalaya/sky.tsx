// Space, the Himalaya with the week as prayer flags, and the yellow road board with what is next.
import { useEffect, useState } from 'react';
import aurora from '../../../assets/worlds/himalaya/w3_sky.webp';
import sat from '../../../assets/worlds/himalaya/w3_sat.webp';
import plane from '../../../assets/worlds/himalaya/w3_plane.webp';
import cloudA from '../../../assets/worlds/himalaya/w1_cloud_a.webp';
import cloudB from '../../../assets/worlds/himalaya/w1_cloud_b.webp';
import cloudC from '../../../assets/worlds/himalaya/w1_cloud_c.webp';
import limpWhite from '../../../assets/worlds/himalaya/w3_limp_white.webp';
import limpYellow from '../../../assets/worlds/himalaya/w3_limp_yellow.webp';
import ledge from '../../../assets/worlds/himalaya/w3_ledge.webp';
import post from '../../../assets/worlds/himalaya/w3_post.webp';
import { Bell } from '../parts';
import { Pic } from '../stage';
import type { WorldDay, WorldProps } from '../types';

const STARS = [
  [22, 170, 1.2, 3.1], [48, 262, 0.9, 4.4], [96, 24, 1.6, 5.2], [118, 188, 1.2, 2.7], [150, 300, 0.9, 3.8],
  [176, 36, 1.2, 4.9], [205, 214, 1.6, 3.3], [236, 156, 0.9, 5.7], [251, 300, 1.2, 2.9], [292, 172, 1.2, 4.1],
  [330, 318, 0.9, 3.6], [352, 150, 1.6, 5.5], [371, 236, 1.2, 4.6], [14, 34, 0.9, 3.9],
]; // prettier-ignore
const AURORA = [
  [0, 0, 26, 110, 7],
  [34, 22, 30, 118, 9],
  [74, 40, 24, 100, 6.4],
  [112, 52, 34, 112, 8.2],
];
const CLOUDS = [
  [cloudA, 452, 250, 132, 120, -40],
  [cloudB, 486, 230, 106, 95, -70],
  [cloudC, 470, 290, 120, 150, -20],
] as const;

/** height of the flag rope at x */
const rope = (x: number) => {
  const t = (x + 5) / 400;
  return 506 + 88 * t * (1 - t) - 14 * t;
};
const ROPE =
  'M' +
  Array.from({ length: 30 }, (_, i) => -6 + i * 14)
    .map((x) => `${x} ${rope(x).toFixed(1)}`)
    .join('L');
const CLOTH = ['blue', 'white', 'red', 'green'];

function Flag({ d, i, onOpen }: { d: WorldDay; i: number; onOpen: () => void }) {
  const said = d.future ? 'still to come' : d.reached ? 'goal reached' : d.today ? 'today' : 'goal missed';
  return (
    <button
      type="button"
      className={'him-flag' + (d.today ? ' is-today' : '')}
      data-day={d.key}
      aria-label={`${d.label}, ${said}`}
      disabled={d.future}
      style={{ left: 10 + i * 53, top: rope(36 + i * 53) - 1 }}
      onClick={onOpen}
    >
      {d.reached ? (
        <span className={'him-fly him-' + CLOTH[i % 4]} style={{ animationDelay: `-${i * 0.17}s` }} />
      ) : d.future ? (
        <span className="him-knot" />
      ) : (
        <img
          src={i % 2 ? limpYellow : limpWhite}
          alt=""
          className="him-limp"
          style={{ animationDuration: `${4 + i * 0.3}s` }}
        />
      )}
      <b>{d.name}</b>
    </button>
  );
}

function Astronaut({ reached }: { reached: boolean }) {
  const [says, setSays] = useState(false);
  useEffect(() => {
    if (!says) return;
    const t = setTimeout(() => setSays(false), 6000);
    return () => clearTimeout(t);
  }, [says]);
  return (
    <div className="him-space">
      <button type="button" className="him-astro" aria-label="Astronaut" onClick={() => setSays((s) => !s)}>
        <span />
      </button>
      <p className="him-bubble" role="status" hidden={!says}>
        {reached ? 'Your kite is at the top. Well done!' : 'I can see your kite from up here!'}
      </p>
    </div>
  );
}

export function Sky({ m, a }: WorldProps) {
  const week = m.show('week');
  return (
    <header className="him-sky" data-zone data-week={week ? '1' : undefined}>
      <div className="him-sky-in">
        <div className="him-py" aria-hidden="true" style={{ '--p': '60px' } as React.CSSProperties}>
          <Pic src={aurora} x={0} y={0} w={390} h={645} />
          <div className="him-aurora">
            {AURORA.map(([x, y, w, h, s], i) => (
              <i
                key={x}
                style={{
                  left: x,
                  top: y,
                  width: w,
                  height: h,
                  animation: `him-aur ${s}s ease-in-out -${i * 2}s infinite`,
                }}
              />
            ))}
          </div>
          <svg viewBox="0 0 390 330" width="390" height="330" className="him-stars" fill="#fff">
            {STARS.map(([x, y, r, s], i) => (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={r}
                style={{ animation: `him-tw ${s}s ease-in-out -${i * 0.7}s infinite` }}
              />
            ))}
          </svg>
          <div className="him-orbit">
            <Pic src={sat} x={0} y={0} w={118} h={73} />
          </div>
        </div>
        <div className="him-dim" aria-hidden="true" />
        <div className="him-plane" aria-hidden="true">
          <i />
          <Pic src={plane} x={0} y={0} w={84} h={39} />
        </div>
        <div aria-hidden="true">
          {CLOUDS.map(([src, y, w, h, s, d]) => (
            <Pic
              key={y}
              src={src}
              x={0}
              y={y}
              w={w}
              h={h}
              className="him-cloud"
              style={{ animationDuration: s + 's', animationDelay: d + 's' }}
            />
          ))}
        </div>
        <Astronaut reached={m.water.reached} />
        <div className="him-hello">
          <h1 className={m.name.length > 14 ? 'is-long' : undefined}>
            {m.greeting}
            {m.name && (
              <>
                ,<br />
                <span>{m.name}</span>
              </>
            )}
          </h1>
          <p>{m.date}</p>
        </div>
        <Bell m={m} a={a} />
        {week && (
          <section className="him-week" aria-label="This week">
            <svg aria-hidden="true" viewBox="0 0 390 640" width="390" height="640" fill="none" strokeWidth="2">
              <path d={ROPE} />
            </svg>
            {m.week.map((d, i) => (
              <Flag key={d.key} d={d} i={i} onOpen={() => a.openDay(d.key)} />
            ))}
          </section>
        )}
      </div>
    </header>
  );
}

export function Board({ m }: WorldProps) {
  const n = m.next;
  // a to-do without a time comes as "12:00\u00a0am, now"
  const anyTime = n?.kind === 'todo' && n.when === '12:00\u00a0am, now' && m.now.getHours() > 0;
  const [when, soon] = !n || anyTime ? ['today', ''] : n.when.split(', ');
  const sub = !n
    ? 'Nothing else is planned for today'
    : n.kind === 'water' && !m.water.reached
      ? m.water.leftText
      : n.sub + (soon ? ', ' + soon : '');
  return (
    <div className="him-ledge" data-zone data-week={m.show('week') ? '1' : undefined}>
      {m.show('next') && (
        <div className="him-sign">
          <Pic src={post} x={48} y={0} w={14} h={96} className="him-post him-art" />
          <Pic src={post} x={296} y={0} w={14} h={96} className="him-post him-art" />
          <section id="wd-next" className="him-board" aria-label="Next">
            <div className="him-board-text">
              <p className="him-when">
                {n
                  ? 'Next, ' + (/^\d/.test(when) ? 'at ' : '') + when.replace(/^[A-Z]/, (c) => c.toLowerCase())
                  : 'The road is clear'}
              </p>
              <h2 className={n && n.what.length > 26 ? 'is-long' : undefined}>{n ? n.what : 'All set'}</h2>
              <p className="him-sub">{sub}</p>
            </div>
            {n && (
              <div className="him-board-act">
                {n.primary && (
                  <button type="button" id="wd-next-go" onClick={(e) => n.primary?.run(e.currentTarget)}>
                    {n.primary.label}
                  </button>
                )}
                <button type="button" id="wd-next-more" onClick={(e) => n.secondary.run(e.currentTarget)}>
                  {n.secondary.label}
                </button>
              </div>
            )}
          </section>
        </div>
      )}
      <div className="him-rock">
        <Pic src={ledge} x={0} y={0} w={390} h={180} className="him-art" />
        {m.show('week') && <p>A flag flies for every day you reached your water goal</p>}
      </div>
    </div>
  );
}
