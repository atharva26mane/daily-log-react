// The way back to the previous design: crashes while drawing and in effects, files that do not load, the link.
import { act, StrictMode, Suspense, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootBody, lookCrashed, readLook, setLookCrashed } from '../../src/app/body';
import { CrashGuard } from '../../src/app/CrashGuard';
import { LoadBoundary } from '../../src/app/LoadBoundary';
import { useStore } from '../../src/app/useStore';
import { clearToasts, ToastHost } from '../../src/components/kit';
import {
  isLoadError,
  lazyWorld,
  loadTwice,
  LOAD_LIMIT_MS,
  LOAD_RETRY_MS,
  LookGuard,
  tryNewLook,
  WorldGuard,
} from '../../src/features/worlds/guard';
import { keepTogether } from '../../src/features/worlds';
import { resolveGo } from '../../src/lib/home/router';
import { store } from '../../src/lib/storage/store';

// "started well" for in-app updates (lib/native/updates.ts): only the crash page takes it back
const markCrashed = vi.hoisted(() => vi.fn());
vi.mock('../../src/lib/native/updates', async (real) => ({ ...(await real<object>()), markCrashed }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let box: HTMLElement;
const text = () => box.textContent;
beforeEach(() => {
  localStorage.clear();
  store.init();
  setLookCrashed(false);
  clearToasts();
  markCrashed.mockClear();
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

let broken = true;
let draws = 0;
function BadDraw() {
  draws++;
  if (broken) throw new Error('draw');
  return <p>new world</p>;
}
function BadEffect() {
  useEffect(() => {
    if (broken) throw new Error('effect');
  }, []);
  return <p>new world</p>;
}
function Page({ W }: { W: React.ComponentType }) {
  useStore();
  if (readLook() === 'worlds')
    return (
      <WorldGuard>
        <Suspense fallback={<i>wait</i>}>
          <W />
        </Suspense>
      </WorldGuard>
    );
  return <p>previous design</p>;
}
const show = (el: React.ReactNode) => act(() => root.render(<StrictMode>{el}</StrictMode>));

describe('WorldGuard', () => {
  for (const [name, W] of [
    ['drawing', BadDraw],
    ['an effect', BadEffect],
  ] as const)
    it(`a crash in ${name}: previous design at once, once, and back with Try again`, async () => {
      broken = true;
      draws = 0;
      store.commit({ data: { '2026-12-24': [{ id: 'a', time: '10:00', cat: 'water', text: '250 ml' }] } } as never);
      const saved = JSON.stringify({ ...localStorage });
      show(
        <>
          <Page W={W} />
          <ToastHost />
        </>,
      );
      expect(text()).toContain('previous design');
      expect(document.documentElement.dataset.look).toBe('classic');
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(draws).toBeLessThan(10);
      expect(text()).toContain('Try again');
      // nothing saved was touched, and the choice of design was not either
      expect(JSON.stringify({ ...localStorage })).toBe(saved);
      // the app runs, so a new version still counts as started and the phone keeps it
      expect(markCrashed).not.toHaveBeenCalled();
      broken = false;
      const b = Array.from(box.querySelectorAll('button')).find((x) => x.textContent === 'Try again')!;
      act(() => b.click());
      expect(text()).toContain('new world');
      expect(document.documentElement.dataset.look).toBe('worlds');
    });
});

describe('files that do not load', () => {
  it('a second try saves it', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(7);
    const p = loadTwice(load);
    await vi.advanceTimersByTimeAsync(LOAD_RETRY_MS);
    expect(await p).toBe(7);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('a connection that never answers counts as not loaded', async () => {
    const p = loadTwice(() => new Promise(() => {})).catch((e) => e);
    await vi.advanceTimersByTimeAsync(2 * LOAD_LIMIT_MS + LOAD_RETRY_MS);
    expect(isLoadError(await p)).toBe(true);
  });
  it('two failures: previous design; Try again loads it afresh', async () => {
    const load = vi
      .fn<() => Promise<{ default: React.ComponentType }>>()
      .mockRejectedValue(new Error('Failed to fetch dynamically imported module'));
    const W = lazyWorld(load);
    show(<Page W={W} />);
    await act(() => vi.advanceTimersByTimeAsync(LOAD_RETRY_MS + 50));
    expect(text()).toBe('previous design');
    expect(load).toHaveBeenCalledTimes(2);
    load.mockResolvedValue({ default: () => <p>new world</p> });
    act(() => tryNewLook());
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(text()).toBe('new world');
  });
});

describe('LookGuard (other screens and sheets)', () => {
  it('a screen that only breaks in the new look is drawn again in the previous one', () => {
    const S = () => {
      if (readLook() === 'worlds') throw new Error('band');
      return <p>history</p>;
    };
    show(
      <LookGuard>
        <S />
      </LookGuard>,
    );
    expect(text()).toBe('history');
    expect(lookCrashed()).toBe(true);
  });
  it('broken in both designs: the guard above takes over and the new look stays', () => {
    broken = true;
    show(
      <LoadBoundary fallback={<p>skeleton</p>}>
        <LookGuard>
          <BadDraw />
        </LookGuard>
      </LoadBoundary>,
    );
    expect(text()).toBe('skeleton');
    expect(readLook()).toBe('worlds');
  });
  it('a screen that could not load is not blamed on the look', () => {
    const S = () => {
      throw new Error('Failed to fetch dynamically imported module: /x.js');
    };
    show(
      <LoadBoundary fallback={<p>skeleton</p>}>
        <LookGuard>
          <S />
        </LookGuard>
      </LoadBoundary>,
    );
    expect(text()).toBe('skeleton');
    expect(readLook()).toBe('worlds');
  });
});

describe('the crash page', () => {
  it('offers the previous design, and the update is not reported as started', () => {
    broken = true;
    setLookCrashed(false);
    show(
      <CrashGuard>
        <BadDraw />
      </CrashGuard>,
    );
    expect(box.querySelector('#app-crash-classic')).toBeTruthy();
    expect(markCrashed).toHaveBeenCalled();
  });
});

describe('the link', () => {
  afterEach(() => history.replaceState(null, '', '/'));
  it('?look=classic is saved, the rest of the address stays', () => {
    history.replaceState(null, '', '/?go=water&look=classic#x');
    bootBody();
    expect(localStorage.getItem('daily_log_look_v1')).toBe('classic');
    expect(document.documentElement.dataset.look).toBe('classic');
    expect(location.search + location.hash).toBe('?go=water#x');
  });
  it('works when storage is blocked, and ignores other values', () => {
    history.replaceState(null, '', '/?look=purple');
    bootBody();
    expect(readLook()).toBe('worlds');
    history.replaceState(null, '', '/?look=classic');
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    bootBody();
    set.mockRestore();
    expect(readLook()).toBe('classic');
  });
  it('go/classic', () => {
    expect(resolveGo('classic', {} as never)).toEqual({ closeAll: true, open: 'classic' });
  });
});

it('a time never breaks in the middle', () => {
  expect(keepTogether('7:00 pm, in 4 h 30 min')).toBe('7:00\u00a0pm, in\u00a04\u00a0h\u00a030\u00a0min');
  expect(keepTogether('12:00 am, now')).toBe('12:00\u00a0am, now');
});
