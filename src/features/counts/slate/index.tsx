// The "School slate" counting board: one row (a trunk in the forest) per mark, tallied in fives.
// Each world has its own surface, way of making a mark and scenery; null is the plain school slate.
import { useLayoutEffect, useRef, useState } from 'react';
import { haptic } from '../../../components/kit';
import type { BoardProps } from '../types';
import { fit } from './fit';
import { Group } from './marks';
import { Below, Burst, Scenery, Wipe, type Look } from './scenery';
import './slate.css';

const HINT: Record<Look, string> = {
  classic: 'Tap a row to chalk it.',
  forest: 'Tap a trunk to notch it.',
  volcano: 'Tap a slab to scratch it.',
  himalaya: 'Tap a roof slate to chalk it.',
  ocean: 'Tap a plank to scratch it.',
  monsoon: 'Tap a row to chalk it up.',
};
const UNDO: Record<Look, string> = {
  classic: 'Rub out last',
  forest: 'Heal last notch',
  volcano: 'Smooth out last',
  himalaya: 'Brush off last',
  ocean: 'Wash off last',
  monsoon: 'Wipe off last',
};

function Tally({
  look,
  ids,
  count,
  fresh,
}: {
  look: Look;
  ids: string[];
  count: number;
  fresh: (id: string) => boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState({ w: 280, h: 90 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth && el.clientHeight) setBox({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { scale, hidden } = fit(count, box.w, box.h);
  const groups: number[] = [];
  for (let i = hidden; i < count; i += 5) groups.push(i);
  return (
    <span className="sl-tally" ref={ref}>
      <span className="sl-groups">
        {hidden > 0 && <span className="sl-earlier">+{hidden} before</span>}
        {groups.map((start) => (
          <Group
            key={start}
            look={look}
            start={start}
            n={Math.min(5, count - start)}
            scale={scale}
            fresh={(i) => !!ids[i] && fresh(ids[i])}
          />
        ))}
      </span>
    </span>
  );
}

function Board({ counter, world, taps, counts, onTap, onUndo }: BoardProps) {
  const look: Look = world ?? 'classic';
  const [old] = useState(() => new Set(taps.map((t) => t.id)));
  const fresh = (id: string) => !old.has(id);
  const [wipe, setWipe] = useState({ mark: -1, n: 0 });
  const total = counts.reduce((a, b) => a + b, 0);
  const columns = look === 'forest';
  return (
    <div className={`sl sl--${look}`} data-look-board={look}>
      <div className="sl-frame">
        <Scenery look={look} />
        <div className={columns ? 'sl-face sl-face--cols' : 'sl-face'}>
          {counter.marks.map((m, i) => {
            const ids = taps.filter((t) => t.mark === i).map((t) => t.id);
            const n = counts[i] ?? 0;
            const last = ids[ids.length - 1];
            return (
              <button
                key={m.id}
                type="button"
                className={`sl-row sl-tone${m.tone}`}
                aria-label={`${m.label}: ${n}. Add one`}
                onClick={() => {
                  haptic('tap');
                  setWipe({ mark: -1, n: wipe.n });
                  onTap(i);
                }}
              >
                <span className="sl-head">
                  <span className="sl-label">{m.label}</span>
                  <span className="sl-count" key={n}>
                    {n}
                  </span>
                </span>
                <Tally look={look} ids={ids} count={n} fresh={fresh} />
                {last && fresh(last) && <Burst key={last} look={look} />}
                {wipe.mark === i && <Wipe key={wipe.n} look={look} />}
              </button>
            );
          })}
        </div>
        <Below look={look} />
      </div>
      <div className="sl-foot">
        <span className="sl-hint">{HINT[look]}</span>
        <button
          type="button"
          className="sl-undo"
          disabled={!total}
          onClick={() => {
            haptic('warn');
            const newest = taps[taps.length - 1];
            setWipe({ mark: newest ? newest.mark : -1, n: wipe.n + 1 });
            onUndo();
          }}
        >
          {UNDO[look]}
        </button>
      </div>
    </div>
  );
}

export function SlateBoard(props: BoardProps) {
  return <Board key={props.counter.id + (props.world ?? '')} {...props} />;
}
