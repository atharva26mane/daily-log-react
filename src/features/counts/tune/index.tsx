// "Tune": each mark is a note. Notes collect along today and "Play my day" sings them back in order.
import { useEffect, useRef, useState } from 'react';
import { haptic } from '../../../components/kit';
import type { BoardProps } from '../types';
import { Lane, Notes, ROOM } from './notes';
import { Scenery } from './scenery';
import { createPlayer, readMuted, saveMuted, type Player } from './sound';
import './tune.css';

/** Time between replayed notes: unhurried for a short day, squeezed so a long one still ends in about 14 s. */
export const stepMs = (n: number) => Math.max(60, Math.min(300, Math.round(14000 / Math.max(1, n))));
/** The longest replay, in notes; a longer day is thinned evenly, keeping its order. */
export const REPLAY_MAX = 220;
export function replayOrder(n: number): number[] {
  const m = Math.min(n, REPLAY_MAX);
  return Array.from({ length: m }, (_, i) => (m === n ? i : Math.round((i * (n - 1)) / (m - 1))));
}

const PAD_WORD = { classic: 'key', forest: 'log', volcano: 'anvil', himalaya: 'bowl', ocean: 'shell', monsoon: 'roof' };

export function TuneBoard(props: BoardProps) {
  // a new counter or theme starts clean: playback stops and the instrument changes
  return <Board key={props.counter.id + ':' + props.world} {...props} />;
}

function Board({ counter, world, taps, counts, onTap, onUndo }: BoardProps) {
  const look = world ?? 'classic';
  const marks = counter.marks.slice(0, 4);
  const notes = taps.filter((t) => t.mark >= 0 && t.mark < marks.length);
  const [muted, setMuted] = useState(readMuted);
  /** index in `notes` being replayed, -1 when not playing */
  const [at, setAt] = useState(-1);
  const [burst, setBurst] = useState({ mark: -1, n: 0 });
  const player = useRef<Player | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const get = () => (player.current ??= createPlayer(world));

  const stop = () => {
    window.clearTimeout(timer.current);
    if (timer.current !== undefined) player.current?.hush();
    timer.current = undefined;
    setAt(-1);
  };

  useEffect(() => {
    const hidden = () => {
      if (!document.hidden) return;
      window.clearTimeout(timer.current);
      timer.current = undefined;
      player.current?.hush();
      setAt(-1);
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.clearTimeout(timer.current);
      player.current?.close();
      player.current = null;
    };
  }, []);

  const play = () => {
    if (at >= 0) return stop();
    if (!notes.length) return;
    haptic('tap');
    const order = replayOrder(notes.length);
    const gap = stepMs(order.length);
    const line = notes.map((t) => t.mark);
    let i = 0;
    const go = () => {
      if (i >= order.length) {
        // let the last note ring
        timer.current = undefined;
        setAt(-1);
        return;
      }
      const n = order[i++];
      setAt(n);
      if (!readMuted()) get().note(line[n]);
      timer.current = window.setTimeout(go, gap);
    };
    go();
  };
  const tap = (i: number) => {
    stop();
    if (!muted) get().note(i);
    haptic('tap');
    setBurst((b) => ({ mark: i, n: b.n + 1 }));
    onTap(i);
  };
  const undo = () => {
    stop();
    haptic('warn');
    onUndo();
  };
  const toggleMute = () => {
    const m = !muted;
    saveMuted(m);
    setMuted(m);
    if (m) player.current?.hush();
    haptic('tap');
  };

  const room = ROOM[look];
  const playing = at >= 0 && at < notes.length;
  const from = playing ? Math.floor(at / room) * room : Math.max(0, notes.length - room);
  const shown = notes.slice(from, from + room);
  const here = playing ? at - from : -1;
  const summary = notes.length === 1 ? '1 note today' : notes.length + ' notes today';

  const pads = marks.map((m, i) => (
    <button
      key={m.id}
      type="button"
      className={'tn-pad tn-m' + m.tone + (playing && notes[at].mark === i ? ' tn-on' : '')}
      onClick={() => tap(i)}
      aria-label={`${m.label}, ${counts[i] ?? 0} today. Play this ${PAD_WORD[look]}`}
    >
      <span className="tn-count">{counts[i] ?? 0}</span>
      <span className="tn-label">{m.label}</span>
      {burst.mark === i && (
        <span key={burst.n} className="tn-burst" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <i key={k} />
          ))}
        </span>
      )}
    </button>
  ));

  const controls = (
    <div className="tn-controls">
      <button type="button" className="tn-play" onClick={play} disabled={!notes.length}>
        {playing ? 'Stop' : 'Play my day'}
      </button>
      <button type="button" className="tn-undo" onClick={undo} disabled={!notes.length}>
        Undo
      </button>
      <button type="button" className="tn-mute" onClick={toggleMute} aria-pressed={muted} aria-label="Mute sound">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9h4l5-4v14l-5-4H4z" />
          <path className="tn-wave" d={muted ? 'M16 9l5 6M21 9l-5 6' : 'M16 9q2 3 0 6M18.5 7q4 5 0 10'} />
        </svg>
      </button>
    </div>
  );

  const note = !notes.length ? (
    <p className="tn-hint">Tap a {PAD_WORD[look]} to write your first note.</p>
  ) : notes.length > shown.length && !playing ? (
    <p className="tn-hint">
      {notes.length} notes today. Showing the latest {shown.length}.
    </p>
  ) : null;

  return (
    <div className="tn" data-w={look} data-n={marks.length} data-playing={playing || undefined}>
      <div className="tn-stage">
        <Scenery world={world} />
        {world !== 'monsoon' && <Notes world={world} notes={shown} at={here} label={summary} />}
        {note}
      </div>
      {world === 'monsoon' ? (
        <>
          <div className="tn-pads" role="group" aria-label={summary}>
            {marks.map((m, i) => (
              <div key={m.id} className={'tn-row tn-m' + m.tone}>
                {pads[i]}
                <Lane mark={i} notes={shown} at={here} />
              </div>
            ))}
          </div>
          {controls}
        </>
      ) : (
        <>
          {controls}
          <div className="tn-pads">{pads}</div>
        </>
      )}
    </div>
  );
}
