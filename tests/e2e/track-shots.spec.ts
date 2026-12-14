import { expect, test, type Page } from '@playwright/test';
import { openFromPlus, openSignedIn } from './helpers';
import { NOW, trackSeed } from './track-seed';

// Phone-size pictures (390 x 844) of ask E Part B for the owner to look at: the Home cards (weekly review, habits,
// medicines), the Weight, Medicines and Habits sheets, the + sheet's favourite meals and caffeine, Insights (weight
// and sleep), the History day, Settings > Tracking and the weekly backups in Settings > Backup. In CI they go to test-results/parity, saved to the
// parity-shots-<branch> branch. Locally: TK_SHOTS_DIR=/some/dir npx playwright test track-shots.
const DIR = process.env.TK_SHOTS_DIR || (process.env.CI ? 'test-results/parity' : '');
const BASE = process.env.TK_BASE || 'http://localhost:4173/';

const COMBOS: [string, string, string][] = [
  ['forest-light', 'forest', 'light'],
  ['volcano-dark', 'volcano', 'dark'],
  ['himalaya-light', 'himalaya', 'light'],
];

const home = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
};
const center = async (p: Page, sel: string) => {
  await expect(p.locator(sel).first()).toBeVisible({ timeout: 10000 });
  await p
    .locator(sel)
    .first()
    .evaluate((e) => e.scrollIntoView({ block: 'center' }));
};
const openInsights = async (p: Page) => {
  await home(p);
  await p.locator('#tabbar .tab[data-tab="settings"]').click();
  await p.locator('.sq-tile[data-go="open-insights-btn"]').click();
  await expect(p.locator('#insights-modal.open #ins-stats')).toBeVisible({ timeout: 15000 });
};

const SCREENS: [string, (p: Page) => Promise<void>][] = [
  [
    'home-review',
    async (p) => {
      await home(p);
      await expect(p.locator('#tk-rv-well')).toBeVisible({ timeout: 10000 });
      await p.locator('#tk-review').evaluate((e) => e.scrollIntoView({ block: 'start' }));
      await p.evaluate(() => window.scrollBy(0, -80));
    },
  ],
  [
    'home-habits-meds',
    async (p) => {
      await home(p);
      await center(p, '#tk-meds');
    },
  ],
  [
    'weight',
    async (p) => {
      await home(p);
      await openFromPlus(p, 'weight');
      await expect(p.locator('#tk-weight.open #tk-w-stats')).toBeVisible();
    },
  ],
  [
    'meds',
    async (p) => {
      await home(p);
      await openFromPlus(p, 'meds');
      await expect(p.locator('#tk-m-list')).toBeVisible();
    },
  ],
  [
    'meds-add',
    async (p) => {
      await home(p);
      await openFromPlus(p, 'meds');
      await p.locator('#tk-m-add').click();
      await p.locator('#tk-m-name').fill('Iron');
      await p.locator('#tk-m-stock').fill('30');
      await p.locator('#tk-m-low').fill('5');
    },
  ],
  [
    'habits',
    async (p) => {
      await home(p);
      await openFromPlus(p, 'habits');
      await expect(p.locator('#tk-h-list')).toBeVisible();
    },
  ],
  [
    'habits-add',
    async (p) => {
      await home(p);
      await openFromPlus(p, 'habits');
      await p.locator('#tk-h-add').click();
      await p.locator('#tk-h-name').fill('Drink water first thing');
      await p.locator('.tk-icon-pick[data-icon="drop"]').click();
    },
  ],
  [
    'plus-caffeine',
    async (p) => {
      await home(p);
      await p.locator('#tabbar [data-tab="add"]').click();
      await expect(p.locator('#qa-modal.open')).toBeVisible();
      await center(p, '#qa-caf');
    },
  ],
  [
    'insights-weight',
    async (p) => {
      await openInsights(p);
      await center(p, '#tk-ins-weight');
    },
  ],
  [
    'insights-sleep',
    async (p) => {
      await openInsights(p);
      await p.locator('#tr-seg').getByText('Sleep', { exact: true }).click();
      await center(p, '#tk-ins-lines');
    },
  ],
  [
    'history-day',
    async (p) => {
      await home(p);
      await p.locator('#tabbar .tab[data-tab="history"]').click();
      await p.locator('.hist-d[data-k="2026-12-12"]').click();
      await center(p, '#p5-habits');
    },
  ],
  [
    'settings-tracking',
    async (p) => {
      await home(p);
      await p.locator('#tabbar .tab[data-tab="settings"]').click();
      await center(p, '#set-habits-row');
    },
  ],
  [
    'backup',
    async (p) => {
      await home(p);
      await p.locator('#tabbar .tab[data-tab="settings"]').click();
      await p.locator('[data-go="open-backup-btn"]').first().click();
      await expect(p.locator('#backup-modal.open #wb-list .wb-row')).toHaveCount(4);
      await p.locator('#wb').evaluate((e) => e.scrollIntoView({ block: 'end' }));
    },
  ],
];

/** The phone's weekly backups for the Backup screen (test only, see src/app/backup.ts). */
const BACKUPS = JSON.stringify(
  ['2026-12-13', '2026-12-06', '2026-11-29', '2026-11-22'].map((k, i) => ({
    name: 'daily-log-weekly-' + k + '.json',
    at: new Date(k + 'T19:30:00').getTime() - (i ? 0 : 60 * 60 * 1000),
    size: 48000 - i * 3100,
    text: JSON.stringify({ version: 1, exportedAt: '', data: {} }),
  })),
);

for (const [cname, theme, mode] of COMBOS) {
  for (const [name, act] of SCREENS) {
    test(`shot ${name} ${cname}`, async ({ page }) => {
      test.skip(!DIR, 'TK_SHOTS_DIR not set (and not CI)');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.clock.setFixedTime(NOW);
      await page.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
      const s = trackSeed();
      const extra: Record<string, string> = {
        daily_log_theme_v1: theme,
        daily_log_ds_v1: JSON.stringify({ mode }),
      };
      if (name === 'backup') extra.dl_backup_test = BACKUPS;
      await openSignedIn(page, { data: s.data, settings: s.settings, extra }, BASE);
      await page.waitForTimeout(800);
      await act(page);
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${DIR}/tk-${name}-${cname}.png` });
    });
  }
}
