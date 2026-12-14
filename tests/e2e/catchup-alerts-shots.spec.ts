import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { seed } from './seed-settings';

// Phone-size pictures (390 x 844) of the safe bottle catch-up, the quick urine slider, Settings > Alerts and a
// reminder's own alert choice, for the owner to look at. In CI they go to test-results/parity, which CI saves to
// the parity-shots-<branch> branch. Locally: CA_SHOTS_DIR=/some/dir npx playwright test catchup-alerts-shots.
const DIR = process.env.CA_SHOTS_DIR || (process.env.CI ? 'test-results/parity' : '');
const BASE = process.env.CA_BASE || 'http://localhost:4173/';
const NOW = new Date('2026-12-12T10:18:00');
const NOW_MS = NOW.getTime();
const TODAY = '2026-12-12';

const COMBOS: [string, string, string][] = [
  ['forest-light', 'forest', 'light'],
  ['volcano-dark', 'volcano', 'dark'],
  ['himalaya-light', 'himalaya', 'light'],
];

// opened 90 min ago with nothing drunk, finish was meant to be 20 min from now: catching up
const BEHIND = { bottleOpen: { start: NOW_MS - 90 * 60000, size: 750, by: NOW_MS + 20 * 60000 } };
// a dark urine visit 8 minutes ago (as the widget saves it)
const DARK = {
  id: NOW_MS - 8 * 60000 + '-urx',
  text: 'Signal: Dark urine',
  cat: 'symptoms',
  time: '10:10',
  createdAt: NOW_MS - 8 * 60000,
  signal: true,
  urine: 3,
};
const REMS = {
  reminders: {
    water: { on: true, mode: 'smart' },
    custom: [{ id: 'r1', label: 'Take vitamins', time: '21:00', days: [], on: true, alert: 'call' }],
  },
  alertsMigrated: true,
};

const tabs = async (p: Page) => expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
const settingsRow = async (p: Page, id: string) => {
  await tabs(p);
  await p.locator('.tab[data-tab="settings"]').click();
  await p.locator(id).scrollIntoViewIfNeeded();
  await p.locator(id).click();
};

type Step = (p: Page) => Promise<void>;
const SCREENS: [string, Step, Record<string, unknown>, boolean][] = [
  [
    'water-catchup',
    async (p) => {
      await tabs(p);
      await p.locator('#tabbar [data-tab="water"]').click();
      await expect(p.locator('#bt-pace')).toContainText('Catching up');
      await expect(p.locator('#bt-pace .wr-pace-why')).toBeVisible();
      await p.locator('#bt-pace').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    },
    BEHIND,
    true,
  ],
  [
    'home-catchup',
    async (p) => {
      await tabs(p);
      await expect(p.locator('#hx-next')).toBeVisible();
      await p.locator('#hx-next').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    },
    BEHIND,
    true,
  ],
  [
    'signal-urine-quick',
    async (p) => {
      await tabs(p);
      await p.locator('#tabbar [data-tab="add"]').click();
      await p.locator('#qa-sig').click();
      await expect(p.locator('#ts-modal.open #ts-quick')).toBeVisible();
    },
    {},
    false,
  ],
  [
    'settings-alerts',
    async (p) => {
      await settingsRow(p, '#set-alerts-row');
      await expect(p.locator('#al-modal')).toHaveClass(/\bopen\b/);
    },
    { alerts: { todo: 'normal' } },
    false,
  ],
  [
    'reminder-alert-pick',
    async (p) => {
      await settingsRow(p, '#set-rem-row');
      await expect(p.locator('#rem-modal')).toHaveClass(/\bopen\b/);
      await p.locator('.r4-rem b').first().click();
      await expect(p.locator('#re-alert')).toBeVisible();
      await p.locator('#re-alert').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    },
    REMS,
    false,
  ],
];

for (const [cname, theme, mode] of COMBOS) {
  for (const [name, act, extra, dark] of SCREENS) {
    test(`shot ${name} ${cname}`, async ({ page }) => {
      test.skip(!DIR, 'CA_SHOTS_DIR not set (and not CI)');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.clock.setFixedTime(NOW);
      const s = seed(extra);
      const data = dark ? { ...s.data, [TODAY]: [...(s.data[TODAY] || []), DARK] } : s.data;
      await openSignedIn(
        page,
        {
          data,
          settings: s.settings,
          extra: { daily_log_theme_v1: theme, daily_log_ds_v1: JSON.stringify({ mode }) },
        },
        BASE,
      );
      await act(page);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${DIR}/ca-${name}-${cname}.png` });
    });
  }
}
