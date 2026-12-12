// Seed and clock of the old app's Home restyle (old repo PR #15: scripts/p2-shots.js and tests/home-p2-tests.js):
// Fri 11 Dec 2026, 10:18, four to-dos, a little water today and a week of water before it.
import type { Page } from '@playwright/test';
import { openSignedIn } from './helpers';

export const P2_DAY = '2026-12-11';
export const P2_NOW = new Date(2026, 11, 11, 10, 18);

let seq = 0;
export const ent = (cat: string, text: string, time: string, more: Record<string, unknown> = {}) => ({
  id: 'e' + ++seq,
  text,
  cat,
  time,
  createdAt: 1765400000000 + seq,
  ...more,
});
export const todo = (id: string, text: string, time: string, due = P2_DAY) => ({
  id,
  text,
  when: 'today',
  due,
  time,
  done: false,
  doneAt: null,
  created: 1,
});

export function p2Data(): Record<string, unknown[]> {
  return {
    [P2_DAY]: [
      ent('water', 'water 250ml', '07:10'),
      ent('water', 'water 300ml', '08:40'),
      ent('food', 'poha', '08:15'),
    ],
    '2026-12-10': [ent('water', 'water 2600ml', '12:00')],
    '2026-12-09': [ent('water', 'water 1500ml', '12:00')],
    '2026-12-08': [ent('water', 'water 2000ml', '12:00')],
    '2026-12-07': [ent('water', 'water 2500ml', '12:00')],
  };
}

export function p2Settings(more: Record<string, unknown> = {}) {
  return {
    onboarded: 'done',
    name: 'Badshah',
    waterTarget: 2500,
    profile: { wake: '06:30', bed: '23:00', goals: [] },
    mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
    wp2: { on: true },
    todos: [
      todo('t1', 'Call the bank', '11:00'),
      todo('t2', 'Gym bag ready', '17:00'),
      todo('t3', 'Pay electricity bill', '09:00'),
      todo('t4', 'Buy socks', ''),
    ],
    ...more,
  };
}

/** Opens old or new at `url` with the p2 seed (theme, kit mode and other keys in `ls`). */
export async function openP2(
  page: Page,
  o: {
    url?: string;
    data?: unknown;
    settings?: unknown;
    theme?: string;
    mode?: string;
    ls?: Record<string, string>;
    when?: Date;
  } = {},
) {
  await page.clock.setFixedTime(o.when || P2_NOW);
  await page.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
  const extra: Record<string, string> = {
    daily_log_theme_v1: o.theme || 'forest',
    dl_wp2_ci_skip: P2_DAY,
    ...(o.mode ? { daily_log_ds_v1: JSON.stringify({ mode: o.mode }) } : {}),
    ...(o.ls || {}),
  };
  await openSignedIn(page, { data: o.data || p2Data(), settings: o.settings || p2Settings(), extra }, o.url);
}
