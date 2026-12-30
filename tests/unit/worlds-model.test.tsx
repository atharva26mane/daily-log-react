// The live model of the worlds (src/features/worlds/model.ts) with the real store: every value follows a change at
// once, ticks settle without showing old rows, undo takes the right entry, broken data never stops the page.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HOLD_MS,
  entryTime,
  heldRows,
  isBottlePart,
  lastWater,
  share,
  useWorld,
  worldWeather,
} from '../../src/features/worlds/model';
import type { WorldActions, WorldModel } from '../../src/features/worlds/types';
import { ui } from '../../src/app/ui';
import { homeBus } from '../../src/features/today/homeBus';
import { KEYS } from '../../src/lib/storage/keys';
import { store } from '../../src/lib/storage/store';
import type { AllData, Entry, Settings } from '../../src/lib/storage/types';
import { bottleFinish } from '../../src/features/water/actions';

const DAY = '2026-12-24';
const T = (h: number, m = 0, d = 24) => new Date(2026, 11, d, h, m);
const w = (id: string, ml: number, time = '10:00', createdAt = T(10).getTime()): Entry => ({
  id,
  text: ml + ' ml',
  cat: 'water',
  time,
  createdAt,
});
const todo = (id: string, more: Record<string, unknown> = {}) => ({
  id,
  text: 'Task ' + id,
  when: 'today',
  due: DAY,
  time: '',
  done: false,
  created: 1,
  ...more,
});

let m: WorldModel;
let a: WorldActions;
let renders = 0;
function Probe() {
  const x = useWorld();
  m = x.m;
  a = x.a;
  renders++;
  return null;
}
const seed = (data: AllData, settings: Record<string, unknown> = {}) =>
  store.commit({ data, settings: { waterTarget: 2500, wp2: { on: false }, ...settings } as Settings });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const show = () => {
  root = createRoot(document.createElement('div'));
  act(() => root!.render(<Probe />));
};
const cleanup = () => {
  act(() => root?.unmount());
  root = null;
};
const run = (f: () => void) => act(() => f());
const btn = (inTodo = false) => {
  const host = document.createElement('div');
  host.innerHTML = inTodo ? '<div data-id="x"><button class="td-check"></button></div>' : '<button></button>';
  document.body.append(host);
  return host.querySelector('button')!;
};

let clockTick = 0;
beforeEach(() => {
  vi.useFakeTimers();
  // each test starts a second later, so the double-tap memory of the last test (kept by the module) is past its window
  vi.setSystemTime(T(14, 30).getTime() + clockTick++ * 1000);
  localStorage.clear();
  delete document.body.dataset.wx;
  ui.setDay(null);
  homeBus.setBell(0);
  seed({});
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('small rules', () => {
  it('weather kinds', () => {
    expect(['clear', '', undefined, 'drizzle', 'rain', 'storm', 'snow', 'fog', 'cloud'].map(worldWeather)).toEqual([
      null,
      null,
      null,
      'rain',
      'rain',
      'storm',
      'snow',
      'fog',
      'cloud',
    ]);
  });
  it('share of any goal', () => {
    expect([share(0, 0), share(500, 0), share(NaN, 2500), share(5000, 2500), share(1250, 2500)]).toEqual([
      0, 1, 0, 1, 0.5,
    ]);
  });
  it('entry times: valid, from the save time, or nothing', () => {
    expect(entryTime({ time: '08:15', createdAt: 0 })).toBe('8:15 am');
    expect(entryTime({ time: '00:05', createdAt: 0 })).toBe('12:05 am');
    expect(entryTime({ time: '25:99', createdAt: T(9, 5).getTime() })).toBe('9:05 am');
    expect(entryTime({ time: undefined as never, createdAt: undefined as never })).toBe('');
  });
});

describe('undo takes the water added last', () => {
  it('a typed earlier time, no createdAt, zero amounts and other kinds', () => {
    const late = w('a', 300, '06:00', T(14).getTime());
    expect(lastWater([w('b', 200), late, { ...w('c', 1), text: 'water' }])).toBe(late);
    const bare = { id: 'z', text: '200 ml', cat: 'water', time: '09:00' } as Entry;
    expect(lastWater([bare])).toBe(bare);
    expect(lastWater([w('b', 200), bare])!.id).toBe('b');
    expect(lastWater([{ id: 'n', text: 'x', cat: 'notes', time: '09:00', createdAt: 9e12 }])).toBeNull();
    expect(lastWater([null as never])).toBeNull();
  });
  it('a finished bottle goes back whole, not another drink', () => {
    const drink = T(14, 20).getTime();
    seed({ [DAY]: [w(drink + '-aaaaa', 200, '14:20', drink)] }, { bottle: { size: 1000 } });
    show();
    run(() => bottleFinish(1000, T(12).getTime(), T(14).getTime()));
    expect(m.water.ml).toBe(1200);
    const e = lastWater(store.data[DAY])!;
    expect(isBottlePart(e, store.settings.bottleLast, DAY)).toBe(true);
    run(() => a.undoWater());
    expect(m.water.ml).toBe(200);
    vi.advanceTimersByTime(400); // a tap after the guard
    run(() => a.undoWater());
    expect(m.water.ml).toBe(0);
    expect(m.water.canUndo).toBe(false);
  });
  it('a double tap on undo within the guard takes back one entry only', () => {
    show();
    run(() => a.addWater(250));
    run(() => a.addWater(500));
    run(() => a.undoWater());
    run(() => a.undoWater());
    expect(m.water.ml).toBe(250);
    vi.advanceTimersByTime(400);
    run(() => a.undoWater());
    expect(m.water.ml).toBe(0);
  });
  it('add then undo, over and over', () => {
    show();
    run(() => a.addWater(250));
    run(() => a.addWater(500));
    expect([m.water.ml, m.water.leftText, m.day.rows.length]).toEqual([750, '1,750 ml to go', 2]);
    run(() => a.undoWater());
    expect(m.water.ml).toBe(250);
  });
});

describe('every value follows', () => {
  it('first draw is right', () => {
    seed({ [DAY]: [w('a', 1250)] }, { name: ' Asha ' });
    document.body.dataset.wx = 'rain';
    show();
    expect([m.water.ml, m.water.f, m.name, m.weather, m.part]).toEqual([1250, 0.5, 'Asha', 'rain', 'day']);
  });
  it('goal, name, world, layout, bell, weather', async () => {
    seed({ [DAY]: [w('a', 1500)] });
    show();
    run(() => store.patchSettings({ waterTarget: 1500, name: 'Ravi', homeLayout: { hidden: ['week'] } }));
    expect([m.water.reached, m.water.leftText, m.name, m.show('week'), m.show('todos')]).toEqual([
      true,
      'Goal reached',
      'Ravi',
      false,
      true,
    ]);
    expect(m.week.find((d) => d.today)!.reached).toBe(true);
    run(() => void store.setLocal(KEYS.theme, 'ocean'));
    expect(m.world).toBe('ocean');
    run(() => homeBus.setBell(3));
    expect(m.bell).toBe(3);
    // only the mark on the page moves, the store does not
    const v = store.getVersion();
    await act(async () => {
      document.body.dataset.wx = 'storm';
      await Promise.resolve();
    });
    expect([m.weather, store.getVersion()]).toEqual(['storm', v]);
  });
  it('time of day, midnight and 4 AM with the page open', () => {
    vi.setSystemTime(T(16, 59, 24));
    seed({ [DAY]: [w('a', 700)] }, { todos: [todo('1', { done: true, doneAt: T(16).getTime() })] });
    show();
    expect(m.part).toBe('day');
    run(() => vi.advanceTimersByTime(90_000));
    expect(m.part).toBe('dusk');
    cleanup();
    vi.setSystemTime(T(23, 59, 24));
    show();
    run(() => vi.advanceTimersByTime(90_000));
    // after midnight it is still this day's log, with its done to-dos
    expect([m.date, m.water.ml, m.todos.rows.length]).toEqual(['Friday 25 December', 700, 1]);
    cleanup();
    vi.setSystemTime(T(3, 59, 25));
    show();
    run(() => vi.advanceTimersByTime(90_000));
    expect([m.water.ml, m.day.rows.length, m.todos.rows.length, m.week.find((d) => d.today)!.date]).toEqual([
      0, 0, 0, 25,
    ]);
  });
});

describe('ticking a to-do', () => {
  it('stays in place ticked, then the list moves on; other changes show at once', () => {
    seed({}, { todos: [todo('1'), todo('2'), todo('3')] });
    show();
    run(() => a.tickTodo('1', null));
    expect(m.todos.rows.map((t) => [t.id, t.done])).toEqual([
      ['1', true],
      ['2', false],
      ['3', false],
    ]);
    run(() =>
      store.patchSettings({
        todos: [
          ...store.settings
            .todos!.filter((t) => t.id !== '3')
            .map((t) => (t.id === '2' ? { ...t, text: 'New text' } : t)),
          todo('4') as never,
        ],
      }),
    );
    expect(m.todos.rows.map((t) => t.text)).toEqual(['Task 1', 'New text', 'Task 4']);
    run(() => vi.advanceTimersByTime(HOLD_MS));
    expect(m.todos.rows.map((t) => t.id)).toEqual(['2', '4', '1']);
  });
  it('two ticks and an untick within the wait', () => {
    seed({}, { todos: [todo('1'), todo('2')] });
    show();
    run(() => a.tickTodo('1', null));
    run(() => a.tickTodo('2', null));
    vi.advanceTimersByTime(400); // a deliberate untick, after the double-tap guard
    run(() => a.tickTodo('1', null));
    expect(m.todos.rows.map((t) => [t.id, t.done])).toEqual([
      ['1', false],
      ['2', true],
    ]);
  });
  it('a row beyond the six shown does not jump in early', () => {
    const live = [{ id: '7' }, { id: 'new' }] as never;
    expect(heldRows([], new Set(['7']), live, [], T(12)).map((x) => x.id)).toEqual(['new']);
  });
  it('Mark done twice on the Next card keeps it done; the card moves on when something else changes', () => {
    vi.setSystemTime(T(14, 31)); // past the double-tap window of earlier tests
    seed({ [DAY]: [w('a', 2500)] }, { todos: [todo('1')] });
    show();
    const el = btn();
    run(() => m.next!.primary!.run(el));
    expect(m.next!.what).toBe('Task 1');
    run(() => m.next!.primary!.run(el));
    expect(store.settings.todos![0].done).toBe(true);
    run(() => store.patchSettings({ name: 'X' }));
    expect(m.next).toBeNull();
  });
  it('leaving the page during the wait leaves no timer', () => {
    seed({}, { todos: [todo('1')] });
    show();
    run(() => a.tickTodo('1', btn(true)));
    cleanup();
    const n = renders;
    vi.advanceTimersByTime(5000);
    expect(renders).toBe(n);
  });
});

describe('Next', () => {
  it("a to-do with no time ('' or missing) says so", () => {
    for (const time of ['', undefined]) {
      seed({ [DAY]: [w('a', 2500)] }, { todos: [todo('1', { time })] });
      show();
      expect([m.next!.what, m.next!.when, m.next!.kind]).toEqual(['Task 1', 'Any time today', 'todo']);
      cleanup();
    }
  });
  it('an open bottle drives it, and Drank it counts at once', () => {
    seed(
      {},
      {
        profile: { wake: '06:30', bed: '23:00' },
        bottle: { size: 1000 },
        bottleOpen: { start: T(14).getTime(), size: 1000, by: T(16).getTime() },
      },
    );
    show();
    expect(m.next!.kind).toBe('bottle');
    const el = btn();
    run(() => m.next!.primary!.run(el));
    expect(m.water.ml).toBeGreaterThan(0);
  });
  it('water kept apart from the bottle still counts for the day', () => {
    seed(
      { [DAY]: [{ ...w('a', 300, '14:10', T(14, 10).getTime()), apart: true }] },
      { bottleOpen: { start: T(14).getTime(), size: 1000, mix: 'apart' } },
    );
    show();
    expect(m.water.ml).toBe(300);
    run(() => a.undoWater());
    expect(m.water.ml).toBe(0);
  });
});

describe('broken data', () => {
  it('never throws', () => {
    seed(
      {
        [DAY]: [
          null,
          'x',
          { id: 'a', cat: 'gone', text: 'Old category', time: '99:99' },
          { id: 'b', cat: 'toString', text: 'odd', time: 7 },
          { id: 'c', cat: 'water', time: '10:00', createdAt: NaN },
          { id: 'd', cat: 'water', text: '300 ml' },
        ],
        '2026-12-23': 'broken',
      } as never,
      {
        waterTarget: 'abc',
        name: null,
        todos: [null, todo('1', { due: undefined }), todo('2', { time: '99' })],
        homeLayout: { hidden: 'x' },
      },
    );
    show();
    expect([m.water.goal, m.water.ml, m.name]).toEqual([2500, 300, '']);
    expect(m.day.rows).toHaveLength(4);
    expect(m.day.rows.every((r) => /^(var\(|#)/.test(r.color) && !/NaN|undefined/.test(r.time + r.text))).toBe(true);
    expect(m.todos.rows.map((t) => t.id)).toEqual(['2']);
  });
  it('500 entries on each day of the week redraw quickly', () => {
    const data: AllData = {};
    for (let d = 21; d <= 24; d++)
      data['2026-12-' + d] = Array.from({ length: 500 }, (_, i) =>
        w(d + '-' + i, 5, '10:' + String(i % 60).padStart(2, '0')),
      );
    seed(data);
    show();
    expect([m.day.rows.length, m.day.earlier, m.water.ml]).toEqual([8, 492, 2500]);
    vi.useRealTimers();
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) run(() => store.patchSettings({ name: 'n' + i }));
    const each = (performance.now() - t0) / 20;
    console.info('redraw with 500 entries a day: ' + each.toFixed(1) + ' ms');
    expect(each).toBeLessThan(100);
  });
});

describe('the big number on the Himalaya roof', () => {
  it('7 digits or more get the short style, fewer keep the normal size', async () => {
    const { Roof } = await import('../../src/features/worlds/himalaya/roof');
    const { Stage } = await import('../../src/features/worlds/stage');
    const host = document.createElement('div');
    const style = (ml: number) => {
      seed({ [DAY]: Array.from({ length: ml / 5000 }, (_, i) => w('x' + i, 5000)) });
      show();
      const r = createRoot(host);
      act(() => r.render(<Stage className="wd-himalaya" label="Water today" m={m}><Roof m={m} a={a} /></Stage>));
      run(() => vi.advanceTimersByTime(3000));
      const cls = host.querySelector('#wd-ml')!.className;
      act(() => r.unmount());
      cleanup();
      return cls;
    };
    expect(style(500_000)).toBe('');
    expect(style(1_250_000)).toBe('is-long');
  });
});
