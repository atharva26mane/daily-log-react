// Home built from the design kit (old repo PR #15, tests/home-p2-tests.js and the changed parts of
// tests/home-next-tests.js): the pure parts behind the scene card greeting, Next up, Today's to-dos, the week strip
// and the check-in card. The page itself is checked in tests/unit/today-ui.test.tsx and tests/e2e/home-p2.spec.ts.
import { describe, expect, it } from 'vitest';
import {
  ALL_SET_P2,
  cap,
  checkinCard,
  fallbackSip,
  homeGreetingP2,
  nextCardP2,
  pickNext,
  todoRows,
  weekDays,
  type FallbackInput,
} from '../../src/lib/home/p2';
import { homeItems, type HomeItem } from '../../src/lib/home/next';
import type { Settings, Todo } from '../../src/lib/storage/types';

const DAY = '2026-12-11';
const at = (h: number, m = 0) => new Date(2026, 11, 11, h, m);
const todo = (id: string, text: string, time: string, due = DAY, more: Partial<Todo> = {}): Todo =>
  ({ id, text, when: 'today', due, time, done: false, doneAt: null, created: 1, ...more }) as unknown as Todo;
const TODOS = [
  todo('t1', 'call the bank', '11:00'),
  todo('t2', 'gym bag ready', '17:00'),
  todo('t3', 'pay electricity bill', '09:00'),
  todo('t4', 'buy socks', ''),
];
const SET = (o: Partial<Settings> = {}): Settings =>
  ({
    onboarded: 'done',
    waterTarget: 2500,
    profile: { wake: '06:30', bed: '23:00', goals: [] },
    mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
    wp2: { on: true },
    todos: TODOS,
    ...o,
  }) as unknown as Settings;
const fb = (o: Partial<FallbackInput> = {}): FallbackInput => ({
  now: at(10, 18),
  waterTotal: 0,
  goal: 2500,
  settings: SET(),
  v1: null,
  glass: 250,
  ...o,
});
const items = (todos: Todo[], now: Date) =>
  homeItems({ now, todayKey: DAY, todos, reminders: [], plan: null, bottle: null });

describe('scene card greeting: sentence case, no full stop', () => {
  it('by the hour', () => {
    expect(homeGreetingP2(at(10, 18))).toBe('Good morning');
    expect(homeGreetingP2(at(14))).toBe('Good afternoon');
    expect(homeGreetingP2(at(19, 5))).toBe('Good evening');
    expect(homeGreetingP2(at(22))).toBe('Good night');
    expect(homeGreetingP2(new Date(2026, 11, 11, 2))).toBe('Good night');
    expect(cap('drink 250 ml')).toBe('Drink 250 ml');
  });
});

describe('Next up never says All set while a sip or a to-do is due', () => {
  it('no water plan and nothing drunk yet: the first glass, with Drank it', () => {
    const now = at(8, 5);
    const I = items([todo('a', 'call the bank', '15:00')], now);
    const f = fallbackSip(I, fb({ now, waterTotal: 0 }));
    expect(f).toMatchObject({ kind: 'water', ml: 250, due: true, firstGlass: true });
    const c = nextCardP2(pickNext(I, f)!, now);
    expect(c.what).toBe('Drink 250 ml');
    expect(c.sub).toBe('Your first glass of the day');
    expect(c.when).toBe('Due now');
    expect(c.primary).toMatchObject({ act: 'log', label: 'Drank it', icon: 'drop', ml: 250 });
    expect(c.ghost).toEqual({ act: 'water', label: 'Water plan' });
  });
  it('after the glass, next up moves to the to-do (not All set)', () => {
    const now = at(8, 5);
    const I = items([todo('a', 'call the bank', '15:00')], now);
    const f = fallbackSip(I, fb({ now, waterTotal: 250 }));
    expect(f).toBeNull();
    const c = nextCardP2(pickNext(I, f)!, now);
    expect(c.what).toBe('call the bank');
    expect(c.when).toBe('3:00 pm, in 6 h 55 min');
    expect(c.sub).toBe('To-do');
    expect(c.primary).toEqual({ act: 'done', label: 'Mark done', icon: 'check', id: 'a' });
    expect(c.ghost).toEqual({ act: 'todos', label: 'To-do list' });
  });
  it("nothing planned but today's goal not met: a glass of water", () => {
    const now = at(15);
    const I = items([], now);
    const f = fallbackSip(I, fb({ now, waterTotal: 500 }));
    expect(f).toMatchObject({ glass: true, due: true });
    const c = nextCardP2(pickNext(I, f)!, now);
    expect(c.what).toBe('Drink 250 ml');
    expect(c.sub).toBe('A glass of water');
  });
  it('goal met and nothing left: All set', () => {
    const now = at(15);
    const I = items([], now);
    expect(fallbackSip(I, fb({ now, waterTotal: 2500 }))).toBeNull();
    expect(pickNext(I, null)).toBeNull();
    expect(ALL_SET_P2).toEqual({ what: 'All set', sub: 'Nothing else is planned for today.' });
  });
  it('a to-do with its time and how long until it ("11:00 am, in 42 min")', () => {
    const now = at(10, 18);
    const I = items([todo('a', 'call the bank', '11:00')], now);
    const c = nextCardP2(pickNext(I, fallbackSip(I, fb({ waterTotal: 2500 })))!, now);
    expect(c.what).toBe('call the bank');
    expect(c.when).toBe('11:00 am, in 42 min');
    expect(c.icon).toBe('list');
    expect(c.color).toBe('var(--accent)');
  });
  it('outside the waking hours there is no fallback glass', () => {
    expect(fallbackSip({ timed: [], open: [] }, fb({ now: at(5, 30) }))).toBeNull();
    expect(fallbackSip({ timed: [], open: [] }, fb({ now: at(23, 30) }))).toBeNull();
    expect(fallbackSip({ timed: [], open: [] }, fb({ now: at(6, 0) }))).not.toBeNull();
  });
  it('the v1 water plan gives the glass (due now or its next sip)', () => {
    const now = at(10, 18);
    expect(fallbackSip({ timed: [], open: [] }, fb({ v1: { on: true, due: { amt: 300, at: 600 } } }))).toEqual({
      kind: 'water',
      at: 618,
      ml: 300,
      due: true,
      plan: true,
    });
    const nx = fallbackSip({ timed: [], open: [] }, fb({ v1: { on: true, next: { amt: 200, at: 700.4 } } }))!;
    expect(nx).toEqual({ kind: 'water', at: 700, ml: 200, due: false, plan: true });
    const c = nextCardP2(nx, now, { sipText: (ml) => 'about a glass (' + ml + ' ml)' });
    expect(c.sub).toBe('About a glass (200 ml)');
    expect(c.when).toBe('11:40 am, in 1 h 22 min');
  });
  it('a reminder has no filled button, only Reminders', () => {
    const x: HomeItem = { kind: 'rem', text: 'Pills', at: 700 };
    const c = nextCardP2(x, at(10, 18));
    expect(c.primary).toBeNull();
    expect(c.ghost).toEqual({ act: 'rems', label: 'Reminders' });
    expect(c.sub).toBe('Reminder');
    expect(c.icon).toBe('bell');
  });
  it('a bottle step: Drank it and Bottle plan', () => {
    const x: HomeItem = { kind: 'bottle', at: 618, ml: 250, due: true, by: '11:00 am', size: 750 };
    const c = nextCardP2(x, at(10, 18), { bottleLabel: (ml) => 'drink ' + ml + ' ml from the bottle' });
    expect(c.what).toBe('Drink 250 ml from the bottle');
    expect(c.sub).toBe('From your 750 ml bottle. Finish by 11:00 am');
    expect(c.primary).toMatchObject({ act: 'bstep', label: 'Drank it', ml: 250 });
    expect(c.ghost).toEqual({ act: 'water', label: 'Bottle plan' });
  });
  it('a bottle step with its own text: the mark and the bottle line', () => {
    const x: HomeItem = {
      kind: 'bottle',
      at: 690,
      ml: 110,
      due: false,
      by: '12:00 pm',
      size: 750,
      what: 'Drink to mark 2 by 11:30 am',
      sub: '110 ml from your 750 ml bottle',
    };
    const c = nextCardP2(x, at(11, 0));
    expect(c.what).toBe('Drink to mark 2 by 11:30 am');
    expect(c.sub).toBe('110 ml from your 750 ml bottle');
  });
});

describe("Today's to-dos", () => {
  it('open ones first (earlier days, then by time), overdue marked, then the one with no time', () => {
    const v = todoRows([...TODOS, todo('t5', 'renew pass', '08:00', '2026-12-09')], at(10, 18))!;
    expect(v.rows.map((r) => r.text)).toEqual([
      'renew pass',
      'pay electricity bill',
      'call the bank',
      'gym bag ready',
      'buy socks',
    ]);
    expect(v.rows[0]).toMatchObject({ late: true, sub: 'Overdue, from an earlier day', time: '8:00 am' });
    expect(v.rows[1]).toMatchObject({ late: true, sub: 'Overdue, was due at 9:00 am', time: '9:00 am' });
    expect(v.rows[2]).toMatchObject({ late: false, sub: 'To-do', time: '11:00 am' });
    expect(v.rows[4]).toMatchObject({ time: null, sub: 'To-do' });
    expect(v.seeAll).toBe('See all');
  });
  it('done today shows as done, not overdue; every-day ones say so', () => {
    const v = todoRows(
      [
        todo('t3', 'pay electricity bill', '09:00', DAY, { done: true, doneAt: at(10, 0).getTime() }),
        todo('d', 'stretch', '', DAY, { daily: 'p1' }),
      ],
      at(10, 18),
    )!;
    expect(v.rows.map((r) => [r.text, r.done, r.late, r.sub])).toEqual([
      ['stretch', false, false, 'Every day'],
      ['pay electricity bill', true, false, 'Done'],
    ]);
  });
  it('six open at most, then "See all N"', () => {
    const many = Array.from({ length: 8 }, (_, i) => todo('m' + i, 'task ' + i, ''));
    const v = todoRows(many, at(10, 18))!;
    expect(v.rows.length).toBe(6);
    expect(v.seeAll).toBe('See all 8');
  });
  it('nothing for today: no list', () => {
    expect(todoRows([todo('x', 'later', '', '2026-12-20')], at(10, 18))).toBeNull();
    expect(todoRows(undefined, at(10, 18))).toBeNull();
  });
});

describe('week strip', () => {
  it('Monday to Sunday, a water ring per day, today picked, later days empty', () => {
    const data = {
      [DAY]: [{ id: 'a', text: 'water 550ml', cat: 'water', time: '07:10', createdAt: 1 }],
      '2026-12-09': [{ id: 'b', text: 'water 2600ml', cat: 'water', time: '12:00', createdAt: 2 }],
    };
    const w = weekDays(data as never, at(10, 18), 2500);
    expect(w.map((d) => d.key)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ]);
    expect(w.map((d) => d.name)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(w[2]).toMatchObject({ p: 1, water: false, label: 'Wednesday 9 December, 2600 ml' });
    expect(w[4]).toMatchObject({ today: true, p: 0.22, water: true });
    expect(w[5]).toMatchObject({ future: true, p: 0 });
  });
});

describe('check-in card', () => {
  const o = { wp2On: true, ciSkip: null };
  it('an open check-in shows as a card (Before lunch at 12:20)', () => {
    const c = checkinCard(SET(), {}, at(12, 20), o)!;
    expect(c.slot).toBe('lunch');
    expect(c.title).toBe('Before lunch');
    expect(c.icon).toBe('bowl');
    expect(c.sub).toMatch(/^(\d+ quick questions?\. Swipe a card to skip it\.|A few quick questions)$/);
  });
  it('not when skipped today, the water plan is off, check-ins are off or before onboarding', () => {
    expect(checkinCard(SET(), {}, at(12, 20), { wp2On: true, ciSkip: DAY })).toBeNull();
    expect(checkinCard(SET(), {}, at(12, 20), { wp2On: false, ciSkip: null })).toBeNull();
    expect(checkinCard(SET({ checkinCards: false } as Partial<Settings>), {}, at(12, 20), o)).toBeNull();
    expect(checkinCard(SET({ onboarded: undefined } as Partial<Settings>), {}, at(12, 20), o)).toBeNull();
  });
});
