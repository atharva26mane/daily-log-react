// jsdom checks of the Tune counting board.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REPLAY_MAX, replayOrder, stepMs, TuneBoard } from '../../src/features/counts/tune';
import { MUTE_KEY } from '../../src/features/counts/tune/sound';
import { WORLD_IDS } from '../../src/lib/settings/look';
import type { Counter } from '../../src/lib/track/counters';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const counter = (n: number): Counter => ({
  id: 'c1',
  name: 'Bad words',
  look: 'tune',
  created: '2026-12-30',
  marks: Array.from({ length: n }, (_, i) => ({ id: 'm' + i, label: 'Twenty letter label' + i, tone: i as 0 })),
});
const taps = (n: number, marks: number) =>
  Array.from({ length: n }, (_, i) => ({ id: 't' + i, mark: i % marks, time: i }));

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  localStorage.clear();
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const button = (name: string) =>
  Array.from(host.querySelectorAll('button')).find((b) =>
    (b.getAttribute('aria-label') ?? b.textContent)!.startsWith(name),
  )!;
const draw = (world: (typeof WORLD_IDS)[number] | null, n: number, marks = 2, onTap = vi.fn(), onUndo = vi.fn()) =>
  act(() =>
    root.render(
      <TuneBoard
        counter={counter(marks)}
        world={world}
        taps={taps(n, marks)}
        counts={Array(marks).fill(0)}
        onTap={onTap}
        onUndo={onUndo}
      />,
    ),
  );

describe('TuneBoard', () => {
  it('draws every theme with 0 and 250 notes, and taps and undoes without audio', () => {
    for (const w of [null, ...WORLD_IDS])
      for (const marks of [1, 4]) {
        draw(w, 0, marks);
        expect(button('Play my day').disabled).toBe(true);
        expect(host.textContent).toContain('first note');
        const onTap = vi.fn();
        const onUndo = vi.fn();
        draw(w, 250, marks, onTap, onUndo);
        act(() => button('Twenty letter label0').click());
        act(() => button('Undo').click());
        expect(onTap).toHaveBeenCalledWith(0);
        expect(onUndo).toHaveBeenCalled();
        expect(host.querySelectorAll('.tn-note').length).toBeLessThanOrEqual(40);
      }
  });
  it('replays to the end and can be stopped', () => {
    vi.useFakeTimers();
    draw('ocean', 3);
    act(() => button('Play my day').click());
    expect(button('Stop')).toBeTruthy();
    act(() => void vi.advanceTimersByTime(2000));
    expect(button('Play my day')).toBeTruthy();
    act(() => button('Play my day').click());
    act(() => button('Stop').click());
    expect(button('Play my day')).toBeTruthy();
  });
  it('remembers mute', () => {
    draw('forest', 1);
    act(() => button('Mute sound').click());
    expect(localStorage.getItem(MUTE_KEY)).toBe('1');
  });
  it('keeps a long day short and in order', () => {
    const o = replayOrder(1000);
    expect(o.length).toBe(REPLAY_MAX);
    expect(o[0]).toBe(0);
    expect(o.at(-1)).toBe(999);
    expect(o.every((v, i) => !i || v > o[i - 1])).toBe(true);
    expect(o.length * stepMs(o.length)).toBeLessThanOrEqual(15000);
  });
});
