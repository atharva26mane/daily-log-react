// Where the fall lands: the week as paper boats, then the cards that only show when needed, on quiet water.
import boat from '../../../assets/worlds/monsoon/w5_boat.webp';
import sog from '../../../assets/worlds/monsoon/w5_sog.webp';
import { Extras } from '../parts';
import type { WorldDay, WorldProps } from '../types';
import { Rings, Stack } from './bits';

const AT = [
  [20, 6],
  [112, 18],
  [204, 4],
  [294, 18],
  [60, 104],
  [156, 112],
  [250, 104],
];

function state(d: WorldDay): string {
  return d.reached ? 'goal reached' : d.today ? 'today, not there yet' : d.future ? 'still to come' : 'goal missed';
}

function Boat({ d, i, open }: { d: WorldDay; i: number; open: (key: string) => void }) {
  const sunk = !d.reached && !d.today && !d.future;
  const [x, y] = AT[i];
  return (
    <button
      type="button"
      data-day={d.key}
      className={'mg-boat' + (sunk ? ' is-sunk' : '') + (d.future ? ' is-future' : '') + (d.today ? ' is-today' : '')}
      aria-label={d.label + ', ' + state(d)}
      style={{ left: x, top: y }}
      onClick={() => open(d.key)}
    >
      <span className="mg-boat-art" aria-hidden="true">
        <img
          src={sunk ? sog : boat}
          alt=""
          draggable={false}
          style={{ animationDuration: 4 + i * 0.3 + 's', animationDelay: -i * 0.9 + 's' }}
        />
      </span>
      <span className="mg-boat-water" aria-hidden="true" />
      <span className="mg-boat-day">{d.name}</span>
    </button>
  );
}

export function River({ m, a }: WorldProps) {
  return (
    <section className="mg-river" data-zone="river">
      <Stack art="pool" n={8} />
      <Rings n={9} h={330} seed={11} />
      {m.show('week') && (
        <div className="mg-week">
          <h2>Your week afloat</h2>
          <p>A dry boat means you reached your goal</p>
          <div className="mg-boats">
            {m.week.slice(0, AT.length).map((d, i) => (
              <Boat key={d.key} d={d} i={i} open={a.openDay} />
            ))}
          </div>
        </div>
      )}
      <Extras m={m} />
    </section>
  );
}
