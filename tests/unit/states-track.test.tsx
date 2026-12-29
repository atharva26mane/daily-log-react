// UI states of the track sheets and rows: wrong input by field, double tap, draft, delete with Undo, limits.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { clearToasts, ToastHost } from '../../src/components/kit';
import { TrackLayer } from '../../src/features/track';
import { CafRow } from '../../src/features/track/QuickTrack';
import { store } from '../../src/lib/storage/store';
import { getTodayKey } from '../../src/lib/time/day';
import { habits, HABIT_MAX } from '../../src/lib/track/habits';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const run = (f: () => void) => act(async () => f());
const click = (s: string) => run(() => $(s).click());
const type = (s: string, v: string) =>
  run(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call($(s), v);
    $(s).dispatchEvent(new Event('input', { bubbles: true }));
  });
const habit = (id: string, name: string) => ({ id, name, icon: 'walk', days: [], created: '2026-12-01' });

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2026-12-12T10:18:00') });
  localStorage.clear();
  ui.openNames().forEach((n) => ui.close(n));
  ui.setDay(null);
  clearToasts();
  store.data = {};
  store.settings = { onboarded: 'done' } as typeof store.settings;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await run(() =>
    root.render(
      <>
        <TrackLayer />
        <CafRow />
        <ToastHost />
      </>,
    ),
  );
});
afterEach(async () => {
  await run(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('track states', () => {
  it('marks the wrong box and keeps a draft of a new habit', async () => {
    await run(() => ui.open('weight'));
    await type('#tk-w-kg', '70');
    await type('#tk-w-waist', 'x');
    await click('#tk-w-save');
    expect($('#tk-w-waist').getAttribute('aria-invalid')).toBe('true');
    expect($('#tk-w-kg').hasAttribute('aria-invalid')).toBe(false);
    await run(() => ui.close('weight'));
    await run(() => ui.open('habits'));
    await click('#tk-h-add');
    await type('#tk-h-name', 'Read');
    await run(() => ui.close('habits'));
    await run(() => ui.open('habits'));
    await click('#tk-h-add');
    expect(($('#tk-h-name') as HTMLInputElement).value).toBe('Read');
  });

  it('logs a double tap once', async () => {
    await run(() => {
      $('[data-caf]').click();
      $('[data-caf]').click();
    });
    expect(store.data[getTodayKey()]).toHaveLength(1);
  });

  it('deletes with Undo, ticks and place kept', async () => {
    await run(() => {
      store.settings = {
        ...store.settings,
        habits: [habit('a', 'Walk'), habit('b', 'Read')],
        habitLog: { '2026-12-11': ['a'] },
      };
      store.emit();
      ui.open('habits');
    });
    await click('[aria-label="Edit Walk"]');
    await click('#tk-h-del');
    expect(habits(store.settings).map((h) => h.id)).toEqual(['b']);
    await click('.ds-toast-act');
    expect(habits(store.settings).map((h) => h.id)).toEqual(['a', 'b']);
    expect(store.settings.habitLog).toEqual({ '2026-12-11': ['a'] });
  });

  it('greys Add habit at the limit and says why', async () => {
    await run(() => {
      store.settings = {
        ...store.settings,
        habits: Array.from({ length: HABIT_MAX }, (_, i) => habit('h' + i, 'H' + i)),
      };
      store.emit();
      ui.open('habits');
    });
    expect(($('#tk-h-add') as HTMLButtonElement).disabled).toBe(true);
    expect($('#tk-h-full').textContent).toContain('Up to');
  });
});
