// Seeds for the living worlds' specs: the new look on, a fixed clock, and days from empty to very full.
import type { Page } from '@playwright/test';
import { openSignedIn } from '../helpers';

export const WORLDS = ['forest', 'volcano', 'himalaya', 'ocean', 'monsoon'] as const;
export const NOW = '2026-12-24T14:30:00+05:30';
const DAY = '2026-12-24';

export function entry(id: string, time: string, cat: string, text: string, day = DAY) {
  return { id, time, cat, text, createdAt: Date.parse(`${day}T${time}:00+05:30`) };
}
const water = (id: string, time: string, ml: number, day = DAY) => entry(id, time, 'water', ml + ' ml', day);

export const SEEDS = {
  /** nothing logged, no to-dos, no name */
  empty: { data: {}, settings: { waterTarget: 2500, onboarded: 'existing' } },
  normal: {
    data: {
      '2026-12-21': [water('a', '10:00', 2600, '2026-12-21')],
      '2026-12-22': [water('b', '10:00', 900, '2026-12-22')],
      '2026-12-23': [water('c', '10:00', 2500, '2026-12-23')],
      [DAY]: [
        entry('e1', '06:30', 'notes', 'Woke up'),
        entry('e2', '08:15', 'food', 'Poha and tea'),
        water('e3', '09:40', 500),
        water('e4', '11:30', 750),
        entry('e5', '13:10', 'food', 'Rice, dal and bhindi'),
      ],
    },
    settings: {
      name: 'Badshah',
      waterTarget: 2500,
      todos: [
        { id: 't1', text: 'Pay phone bill', when: 'today', due: DAY, time: '', done: false, createdAt: 1 },
        { id: 't2', text: 'Call home', when: 'today', due: DAY, time: '19:00', done: false, createdAt: 2 },
      ],
    },
  },
  /** very long texts, 20 entries, 9 to-dos (one late), far over the goal */
  full: {
    data: {
      [DAY]: Array.from({ length: 20 }, (_, i) =>
        i % 2
          ? water('w' + i, String(6 + Math.floor(i / 3)).padStart(2, '0') + ':' + (i % 3) * 20, 350)
          : entry(
              'f' + i,
              String(6 + Math.floor(i / 3)).padStart(2, '0') + ':1' + (i % 3),
              'food',
              i === 18 ? 'Paneer butter masala with four butter rotis, jeera rice, salad, buttermilk and one gulab jamun' : 'Snack ' + i,
            ),
      ).map((e) => ({ ...e, time: e.time.length < 5 ? e.time + '0' : e.time })),
    },
    settings: {
      name: 'Venkatanarasimharajuvaripeta',
      waterTarget: 1800,
      todos: Array.from({ length: 9 }, (_, i) => ({
        id: 't' + i,
        text: i === 0 ? 'Submit the very long quarterly infrastructure report to the training coordinator' : 'Task number ' + i,
        when: 'today',
        due: i === 1 ? '2026-12-22' : DAY,
        time: i % 2 ? '18:0' + i : '',
        done: false,
        createdAt: i,
      })),
    },
  },
} as const;
export type SeedName = keyof typeof SEEDS;

export async function openWorld(
  page: Page,
  world: (typeof WORLDS)[number],
  seed: SeedName = 'normal',
  extra: Record<string, string> = {},
  at = NOW,
) {
  await page.clock.install({ time: new Date(at) });
  await openSignedIn(page, {
    ...SEEDS[seed],
    extra: { daily_log_look_v1: 'worlds', daily_log_theme_v1: world, ...extra },
  });
}
