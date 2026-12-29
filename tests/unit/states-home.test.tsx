// UI states on Home and the day cards: double-tap safety, Undo after delete, names, "why is it grey".
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { ToastHost } from '../../src/components/kit';
import { deleteById } from '../../src/features/today/actions';
import { UndoBar } from '../../src/features/today/DayCards';
import { TAP_GAP_MS, tooSoon } from '../../src/features/today/tapOnce';
import { store } from '../../src/lib/storage/store';
import type { AllData } from '../../src/lib/storage/types';
import { getTodayKey } from '../../src/lib/time/day';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Home states', () => {
  it('ignores a quick second tap on the same button', () => {
    const b = document.createElement('button');
    expect(tooSoon(b, 1000)).toBe(false);
    expect(tooSoon(b, 1100)).toBe(true);
    expect(tooSoon(b, 1000 + TAP_GAP_MS)).toBe(false);
    expect(tooSoon(document.createElement('button'), 1100)).toBe(false);
  });

  it('brings a deleted entry back with Undo and says so', async () => {
    const day = getTodayKey(new Date());
    store.data = { [day]: [{ id: 'a', text: 'poha', cat: 'food', time: '09:00', createdAt: 1 }] } as AllData;
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    await act(async () => {
      root.render(
        <>
          <UndoBar />
          <ToastHost />
        </>,
      );
    });
    const undo = host.querySelector<HTMLButtonElement>('#undo-bar button')!;
    expect(undo.tabIndex).toBe(-1);
    await act(async () => deleteById('a', day));
    expect(undo.tabIndex).toBe(0);
    await act(async () => undo.click());
    expect(store.data[day]).toHaveLength(1);
    expect(host.textContent).toContain('Entry is back');
    await act(async () => root.unmount());
  });
});
