// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { SlateBoard } from '../../src/features/counts/slate';
import { fit } from '../../src/features/counts/slate/fit';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it('fits 0 and many marks, hiding only whole fives', () => {
  expect(fit(0, 280, 90)).toEqual({ scale: 1.5, hidden: 0 });
  const many = fit(233, 280, 70);
  expect(many.hidden).toBeGreaterThan(0);
  expect(many.hidden % 5).toBe(0);
});

it('draws one row per mark in every world, taps and undoes', () => {
  const marks = ['One', 'Two', 'Three'].map((label, i) => ({ id: 'm' + i, label, tone: i as 0 | 1 | 2 }));
  const counter = { id: 'c', name: 'x', look: 'slate' as const, created: '2026-01-01', marks };
  for (const world of [null, 'forest', 'volcano', 'himalaya', 'ocean', 'monsoon'] as const) {
    const el = document.createElement('div');
    const root = createRoot(el);
    const onTap = vi.fn();
    const onUndo = vi.fn();
    const taps = [{ id: 'a', mark: 1, time: 1 }];
    act(() =>
      root.render(
        <SlateBoard counter={counter} world={world} taps={taps} counts={[0, 1, 0]} onTap={onTap} onUndo={onUndo} />,
      ),
    );
    const rows = el.querySelectorAll<HTMLButtonElement>('.sl-row');
    expect(rows).toHaveLength(3);
    expect(el.querySelectorAll('.sl-mark')).toHaveLength(1);
    act(() => rows[2].click());
    expect(onTap).toHaveBeenCalledWith(2);
    act(() => el.querySelector<HTMLButtonElement>('.sl-undo')!.click());
    expect(onUndo).toHaveBeenCalled();
    act(() => root.unmount());
  }
});
