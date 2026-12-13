import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { seed } from './seed-settings';

// Phone-size pictures (390 x 844) of Settings > Alerts > Quiet for today, off and on (with two kinds picked), for the
// owner to look at. In CI they go to test-results/parity, which CI saves to the parity-shots-<branch> branch.
// Locally: QT_SHOTS_DIR=/some/dir npx playwright test quiet-shots.
const DIR = process.env.QT_SHOTS_DIR || (process.env.CI ? 'test-results/parity' : '');
const BASE = process.env.QT_BASE || 'http://localhost:4173/';
const NOW = new Date('2026-12-13T22:00:00');

const COMBOS: [string, string, string][] = [
  ['forest-light', 'forest', 'light'],
  ['volcano-dark', 'volcano', 'dark'],
  ['himalaya-light', 'himalaya', 'light'],
];

const openAlerts = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await p.locator('.tab[data-tab="settings"]').click();
  await p.locator('#set-alerts-row').scrollIntoViewIfNeeded();
  await p.locator('#set-alerts-row').click();
  await expect(p.locator('#al-modal')).toHaveClass(/\bopen\b/);
};

const SCREENS: [string, Record<string, unknown>, (p: Page) => Promise<void>][] = [
  [
    'quiet-off',
    {},
    async (p) => {
      await openAlerts(p);
      await p.locator('#al-quiet-row').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    },
  ],
  [
    'quiet-on',
    { quietToday: { day: '2026-12-13', kinds: ['water', 'todo'] } },
    async (p) => {
      await openAlerts(p);
      await expect(p.locator('#al-quiet-row')).toContainText('Quiet until 4:00 AM');
      await p.locator('#al-quiet-off').evaluate((e) => e.scrollIntoView({ block: 'end' }));
    },
  ],
  [
    'settings-row-quiet',
    { quietToday: { day: '2026-12-13', kinds: 'all' } },
    async (p) => {
      await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
      await p.locator('.tab[data-tab="settings"]').click();
      await expect(p.locator('#set-alerts-row')).toContainText('Quiet until 4:00 AM');
      await p.locator('#set-alerts-row').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    },
  ],
];

for (const [cname, theme, mode] of COMBOS) {
  for (const [name, extra, act] of SCREENS) {
    test(`shot ${name} ${cname}`, async ({ page }) => {
      test.skip(!DIR, 'QT_SHOTS_DIR not set (and not CI)');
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
      await page.screenshot({ path: `${DIR}/qt-${name}-${cname}.png` });
    });
  }
}
