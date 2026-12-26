// Settings > Watch: the switch (off by default) and, when it is on, a fake watch to try the link without a real one.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Button, Icon, Switch } from '../../components/kit';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { setWatch } from './daily';
import { makePair, type Pair } from './pair';
import './watch.css';

export function WatchRow() {
  const on = lsGet(KEYS.watchOn) === '1';
  const [test, setTest] = useState(false);
  return (
    <>
      <div className="ds-set-row r4-row" id="set-watch-row" style={{ '--row-c': 'var(--accent)' } as CSSProperties}>
        <span className="ds-set-ic">
          <Icon name="bell" />
        </span>
        <span className="ds-set-label">
          <span>Watch</span>
          <small>For the watch app being built. Nothing runs while this is off.</small>
        </span>
        <Switch
          id="set-watch"
          label="Watch"
          checked={on}
          onChange={(v) => {
            setWatch(v);
            if (!v) setTest(false);
          }}
        />
      </div>
      {on && (
        <div className="watch-try">
          <Button variant="outline" onClick={() => setTest(!test)}>
            {test ? 'Close the fake watch' : 'Open the fake watch'}
          </Button>
          {test && <FakeWatchScreen />}
        </div>
      )}
    </>
  );
}

const clock = (min: number) => (min < 0 ? '' : Math.floor(min / 60) + ':' + String(min % 60).padStart(2, '0'));
const THEMES = ['Forest', 'Volcano', 'Ocean'];
const THIRST = ['None', 'A little', 'Very'];

export function FakeWatchScreen() {
  const ref = useRef<Pair | null>(null);
  const water = useRef<number[]>([]);
  const [, draw] = useState(0);
  const [linked, setLinked] = useState(true);
  useEffect(() => {
    const p = makePair();
    ref.current = p;
    p.connect();
    const t = setInterval(() => {
      p.step(100);
      draw((n) => n + 1);
    }, 100);
    return () => {
      clearInterval(t);
      p.disconnect();
      ref.current = null;
    };
  }, []);
  const p = ref.current;
  if (!p) return null;
  const w = p.watch;
  const tap = (f: () => void) => () => {
    f();
    draw((n) => n + 1);
  };
  return (
    <div className="watch-face" data-testid="fake-watch">
      <p className="watch-note">A tap here is saved in your real log.</p>
      <p className="watch-big" data-testid="watch-total">
        {w.total()} / {w.goal} ml
      </p>
      <p>{w.nextMin >= 0 ? 'Next ' + w.nextMl + ' ml at ' + clock(w.nextMin) : 'No next sip'}</p>
      <div className="watch-btns">
        <Button variant="primary" onClick={tap(() => water.current.push(w.logWater(200, 0, 0xffff)))}>
          +200 ml
        </Button>
        <Button
          variant="outline"
          onClick={tap(() => {
            const last = water.current.pop();
            if (last) w.undoWater(last);
          })}
        >
          Undo
        </Button>
      </div>
      {[...w.todos.values()].map((t) => (
        <button
          key={'t' + t.id}
          type="button"
          className="watch-line"
          onClick={tap(() => w.setTodo(t.id, t.done ? 0 : 1))}
        >
          <span>{t.done ? '☑' : '☐'} </span>
          {t.name} <small>{clock(t.due)}</small>
        </button>
      ))}
      {[...w.rems.values()].map((r) => (
        <div key={'r' + r.id} className="watch-line">
          <span>
            {r.name} <small>{clock(r.due)}</small> {['', '', 'done', 'snoozed', 'rejected'][r.state]}
          </span>
          <span className="watch-btns">
            <Button variant="primary" onClick={tap(() => w.remAction(r.id, 1))}>
              Done
            </Button>
            <Button variant="outline" onClick={tap(() => w.remAction(r.id, 2))}>
              Snooze
            </Button>
            <Button variant="outline" onClick={tap(() => w.remAction(r.id, 3))}>
              Reject
            </Button>
          </span>
        </div>
      ))}
      <p>Thirst: {w.body[0].level === 255 ? 'not said' : THIRST[w.body[0].level]}</p>
      <div className="watch-btns">
        {THIRST.map((name, i) => (
          <Button key={name} variant="outline" onClick={tap(() => w.logBody(0, i))}>
            {name}
          </Button>
        ))}
      </div>
      <p className="watch-note">
        {THEMES[w.theme]} · waiting to be confirmed: <span data-testid="watch-waiting">{w.outbox.length}</span>
      </p>
      <Button
        variant="outline"
        onClick={() => {
          if (linked) p.disconnect();
          else p.connect();
          setLinked(!linked);
        }}
      >
        {linked ? 'Drop the link' : 'Join the link again'}
      </Button>
    </div>
  );
}
