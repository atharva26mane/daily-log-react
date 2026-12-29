// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  const subs = new Set<() => void>();
  return {
    subs,
    syncText: 'Synced',
    subscribe: (fn: () => void) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    onOnline: vi.fn(),
  };
});
vi.mock('../../src/app/cloud', () => ({ cloud: fake }));

import { HIDE_AFTER_MS, SHOW_AFTER_MS, SyncLine } from '../../src/features/syncline';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let box: HTMLDivElement;
let root: Root;
let online = true;

const net = (on: boolean) =>
  act(() => {
    online = on;
    window.dispatchEvent(new Event(on ? 'online' : 'offline'));
  });
const sync = (t: string) =>
  act(() => {
    fake.syncText = t;
    fake.subs.forEach((f) => f());
  });
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
  online = true;
  fake.syncText = 'Synced';
  box = document.createElement('div');
  root = createRoot(box);
  act(() => root.render(<SyncLine />));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('sync line', () => {
  it('shows nothing when all is well, or on a short drop', () => {
    net(false);
    wait(SHOW_AFTER_MS - 1);
    net(true);
    wait(SHOW_AFTER_MS);
    expect(box.textContent).toBe('');
  });

  it('shows offline, and goes once back for good', () => {
    net(false);
    wait(SHOW_AFTER_MS);
    expect(box.textContent).toBe('Offline. Saved on this phone.');
    net(true);
    wait(HIDE_AFTER_MS - 1);
    net(false);
    wait(HIDE_AFTER_MS);
    expect(box.textContent).toContain('Offline');
    net(true);
    wait(HIDE_AFTER_MS);
    expect(box.textContent).toBe('');
  });

  it('keeps a failed save up through the next try, with retry', () => {
    sync('Waiting for internet');
    wait(SHOW_AFTER_MS);
    expect(box.textContent).toContain('Not in cloud yet.');
    act(() => box.querySelector('button')!.click());
    expect(fake.onOnline).toHaveBeenCalled();
    sync('Saving');
    wait(HIDE_AFTER_MS * 2);
    expect(box.textContent).toContain('Not in cloud yet.');
    sync('Synced');
    wait(HIDE_AFTER_MS);
    expect(box.textContent).toBe('');
  });
});
