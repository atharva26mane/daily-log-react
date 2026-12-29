import { act, useRef, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { CrashGuard } from '../../src/app/CrashGuard';
import { LoadBoundary } from '../../src/app/LoadBoundary';
import { deleteById, undoDelete } from '../../src/features/today/actions';
import { useRowSwipe } from '../../src/features/today/useRowSwipe';
import { todoRows } from '../../src/lib/home/p2';
import { store } from '../../src/lib/storage/store';
import type { AllData, Todo } from '../../src/lib/storage/types';
import { getTodayKey } from '../../src/lib/time/day';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function show(node: ReactNode) {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  await act(async () => root.render(node));
  return { host, root };
}

describe('f13', () => {
  it('a redraw in the middle of a swipe keeps the swipe', async () => {
    vi.useFakeTimers();
    const onAction = vi.fn();
    function List({ n }: { n: number }) {
      const ref = useRef<HTMLUListElement>(null);
      useRowSwipe(
        ref,
        'li',
        () => true,
        (a, id) => onAction(a, id, n),
      );
      return (
        <ul ref={ref}>
          <li data-id="a">x</li>
        </ul>
      );
    }
    const { host, root } = await show(<List n={1} />);
    const li = host.querySelector('li')!;
    const touch = (type: string, x: number) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'touches', { value: [{ clientX: x, clientY: 0 }] });
      li.dispatchEvent(e);
    };
    touch('touchstart', 200);
    touch('touchmove', 150);
    await act(async () => root.render(<List n={2} />));
    touch('touchmove', 60);
    touch('touchend', 60);
    vi.advanceTimersByTime(300);
    expect(onAction).toHaveBeenCalledWith('del', 'a', 2);
    expect(li.classList.contains('swiping')).toBe(false);
    vi.useRealTimers();
    await act(async () => root.unmount());
  });

  it('Undo brings back every delete, newest first', () => {
    const day = getTodayKey();
    const e = (id: string) => ({ id, text: id, cat: 'food', time: '09:00', createdAt: 1 });
    store.data = { [day]: [e('a'), e('b'), e('c')] } as AllData;
    deleteById('a', day);
    deleteById('b', day);
    undoDelete();
    undoDelete();
    expect(store.data[day].map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('deleting a medicine entry unticks the dose and Undo ticks it again', () => {
    const day = getTodayKey();
    const entry = { id: 'm', text: 'med', cat: 'meds', time: '09:00', createdAt: 1, dose: 'x@09:00' };
    store.data = { [day]: [entry] } as unknown as AllData;
    store.settings = {
      ...store.settings,
      meds: [{ id: 'x', stock: 4 }],
      medLog: { [day]: { 'x@09:00': 5 } },
    } as unknown as typeof store.settings;
    const now = () => store.settings as unknown as { meds: { stock: number }[]; medLog: Record<string, unknown> };
    deleteById('m', day);
    expect(now().meds[0].stock).toBe(5);
    expect(now().medLog[day]).toBeUndefined();
    undoDelete();
    expect(now().meds[0].stock).toBe(4);
    expect(now().medLog[day]).toEqual({ 'x@09:00': 5 });
  });

  it('a to-do ticked before midnight stays after midnight', () => {
    const t = { id: '1', text: 'x', due: '2026-12-10', done: true, doneAt: new Date(2026, 11, 10, 23).getTime() };
    expect(todoRows([t as Todo], new Date(2026, 11, 11, 1))?.rows).toHaveLength(1);
  });

  it('a screen that throws shows the error, a missing file the fallback', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Bad = ({ m }: { m: string }): ReactNode => {
      throw new Error(m);
    };
    for (const [m, want] of [
      ['boom', 'broken'],
      ['Failed to fetch dynamically imported module: /x.js', 'skeleton'],
    ]) {
      const { host, root } = await show(
        <LoadBoundary fallback="skeleton" broken={() => 'broken'}>
          <Bad m={m} />
        </LoadBoundary>,
      );
      expect(host.textContent).toBe(want);
      await act(async () => root.unmount());
    }
    const { host, root } = await show(
      <CrashGuard>
        <Bad m="boom" />
      </CrashGuard>,
    );
    expect(host.querySelector('#app-crash-export')).toBeTruthy();
    await act(async () => root.unmount());
    vi.restoreAllMocks();
  });
});
