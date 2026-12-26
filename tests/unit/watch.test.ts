// The fake watch against Daily Log's phone side: same rules as the phone, confirmed only after saving, nothing twice.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makePair, type Pair } from '../../src/features/watch/pair';
import { readWatch } from '../../src/features/watch/daily';
import { store } from '../../src/lib/storage/store';
import { getTodayKey } from '../../src/lib/time/day';
import { dayEntries, getWaterTotal } from '../../src/lib/water/amount';

const run = (p: Pair, ms = 10000) => {
  for (let t = 0; t < ms; t += 100) {
    vi.advanceTimersByTime(100);
    p.step(100);
  }
};
const total = () => getWaterTotal(dayEntries(store.data, getTodayKey()));
const todos = () => store.settings.todos as { id: string; done: boolean }[];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-26T12:00:00+05:30'));
  localStorage.clear();
  store.commit({
    data: {},
    settings: { todos: [{ id: 'a', text: 'Call Aai', due: getTodayKey(), done: false }] } as never,
  });
});

describe('watch link', () => {
  it('logs water once, confirms after saving, and can undo it', () => {
    const p = makePair();
    p.connect();
    run(p);
    const id = p.watch.logWater(200, 0, 0xffff);
    run(p);
    expect(total()).toBe(200);
    expect(p.watch.outbox.length).toBe(0);
    expect(p.watch.total()).toBe(200);
    p.watch.undoWater(id);
    run(p);
    expect(total()).toBe(0);
    expect(p.watch.total()).toBe(0);
  });

  it('keeps a log while the link is down, then counts it once', () => {
    const p = makePair();
    p.connect();
    run(p);
    p.disconnect();
    p.watch.logWater(150, 0, 0xffff);
    run(p);
    expect(total()).toBe(0);
    expect(p.watch.outbox.length).toBe(1);
    p.connect();
    run(p, 30000);
    expect(total()).toBe(150);
    expect(p.watch.outbox.length).toBe(0);
  });

  it('does not confirm what could not be saved', () => {
    const p = makePair();
    p.connect();
    run(p);
    const real = Storage.prototype.setItem;
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
      if (k.includes('data')) throw new Error('full');
      real.call(this, k, v);
    });
    p.watch.logWater(200, 0, 0xffff);
    run(p);
    expect(p.watch.outbox.length).toBe(1);
    expect(readWatch().applied).toBe(0);
    full.mockRestore();
  });

  it('sets a to-do done or brought back, never flips it', () => {
    const p = makePair();
    p.connect();
    run(p);
    const t = [...p.watch.todos.values()][0];
    p.watch.setTodo(t.id, 1);
    run(p);
    expect(todos()[0].done).toBe(true);
    p.watch.setTodo(t.id, 1);
    run(p);
    expect(todos()[0].done).toBe(true);
    p.watch.setTodo(t.id, 0);
    run(p);
    expect(todos()[0].done).toBe(false);
  });

  it('saves a body signal from the watch', () => {
    const p = makePair();
    p.connect();
    run(p);
    p.watch.logBody(0, 2);
    run(p);
    expect(JSON.stringify(store.settings.wp2)).toContain('"thirst"');
    expect(p.watch.outbox.length).toBe(0);
  });

  it('a freshly installed phone takes on a watch that already counts high', () => {
    const p = makePair();
    p.watch.nextLogId = 500;
    p.connect();
    run(p);
    p.watch.logWater(200, 0, 0xffff);
    run(p, 20000);
    expect(total()).toBe(200);
    expect(p.watch.outbox.length).toBe(0);
  });
});
