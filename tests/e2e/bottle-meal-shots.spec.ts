import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { seed } from './seed-settings';

// Phone-size pictures (390 x 844) of the bottle plan and the meal reminders, for the owner to look at.
// In CI they go to test-results/parity, which CI saves to the parity-shots-<branch> branch for review.
// Locally: BM_SHOTS_DIR=/some/dir npx playwright test bottle-meal-shots (skipped when neither is set).
const DIR = process.env.BM_SHOTS_DIR || (process.env.CI ? 'test-results/parity' : '');
const BASE = process.env.BM_BASE || 'http://localhost:4173/';
const NOW = new Date('2026-12-12T10:18:00');
const NOW_MS = NOW.getTime();

const COMBOS: [string, string, string][] = [
  ['forest-light', 'forest', 'light'],
  ['volcano-dark', 'volcano', 'dark'],
  ['himalaya-light', 'himalaya', 'light'],
];

const BOTTLE = { bottleOpen: { start: NOW_MS - 40 * 60000, size: 750, by: NOW_MS + 80 * 60000 } };
const MEALS = {
  reminders: {
    water: { on: true, mode: 'smart' },
    custom: [
      {
        id: 'm1',
        label: 'Take vitamin D',
        time: '13:20',
        days: [],
        on: true,
        meal: { meal: 'lunch', rel: 'after', gap: 20 },
      },
      {
        id: 'm2',
        label: 'Iron tablet',
        time: '20:00',
        days: [],
        on: true,
        meal: { meal: 'dinner', rel: 'before', gap: 30 },
      },
      { id: 'r1', label: 'Take vitamins', time: '09:00', days: [1, 3, 5], on: true },
    ],
  },
};

const tabs = async (p: Page) => expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
const openRem = async (p: Page) => {
  await tabs(p);
  await p.locator('.tab[data-tab="settings"]').click();
  await p.locator('#set-rem-row').click();
  await expect(p.locator('#rem-modal')).toHaveClass(/\bopen\b/);
};

type Step = (p: Page) => Promise<void>;
const SCREENS: [string, Step, Record<string, unknown>][] = [
  [
    'home-bottle-step',
    async (p) => {
      await tabs(p);
      await expect(p.locator('#hx-next')).toBeVisible();
      await p.locator('#hx-next').scrollIntoViewIfNeeded();
    },
    BOTTLE,
  ],
  [
    'water-bottle-card',
    async (p) => {
      await tabs(p);
      await p.locator('#tabbar [data-tab="water"]').click();
      await expect(p.locator('#bt-pace')).toBeVisible();
      // Centre the step card so the tab bar does not cover its last line.
      await p.locator('#bt-pace').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    },
    BOTTLE,
  ],
  [
    'reminders-meal-list',
    async (p) => {
      await openRem(p);
      await p.locator('#rem-list').scrollIntoViewIfNeeded();
    },
    MEALS,
  ],
  [
    'reminders-meal-add',
    async (p) => {
      await openRem(p);
      await p.locator('#rem-label').fill('take vitamin D after lunch');
      await expect(p.locator('#rem-meal')).toBeVisible();
      await p.locator('#rem-meal').scrollIntoViewIfNeeded();
    },
    {},
  ],
  [
    'ai-meal-card',
    async (p) => {
      await tabs(p);
      await p.locator('#tabbar [data-tab="add"]').click();
      await p.locator('#qa-ask .go').click();
      await expect(p.locator('#chat-modal.open #chat-input')).toBeVisible();
      await p.locator('#chat-input').fill('remind me to take my pill 30 min before dinner');
      await p.locator('#chat-send-btn').click();
      await expect(p.locator('#chat-log .r2-card .r4-meal')).toBeVisible({ timeout: 10000 });
    },
    {},
  ],
];

for (const [cname, theme, mode] of COMBOS) {
  for (const [name, act, extra] of SCREENS) {
    test(`shot ${name} ${cname}`, async ({ page }) => {
      test.skip(!DIR, 'BM_SHOTS_DIR not set (and not CI)');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.clock.setFixedTime(NOW);
      const s = seed(extra);
      await openSignedIn(
        page,
        {
          data: s.data,
          settings: s.settings,
          extra: { daily_log_theme_v1: theme, daily_log_ds_v1: JSON.stringify({ mode }) },
        },
        BASE,
      );
      await act(page);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${DIR}/bm-${name}-${cname}.png` });
    });
  }
}
