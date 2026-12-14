import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { FIXED_NOW } from './parity';
import { openSignedIn, toSettings } from './helpers';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

// Phone-size pictures (390 x 844) of Home, History, More, Settings and the + sheet for the owner to look at
// (ask "Simpler screens and More tab"), with how many screens tall each one is. The same spec runs on main
// (before) and on the change (after). In CI they go to test-results/parity, which CI saves to the
// parity-shots-<branch> branch. Locally: SIMPLER_DIR=/some/dir SIMPLER_TAG=after npx playwright test simpler-shots.
const DIR = process.env.SIMPLER_DIR || (process.env.CI ? 'test-results/parity' : '');
const TAG = process.env.SIMPLER_TAG || 'before';
const H = 844;

const COMBOS: [string, string, string][] = [
  ['forest-light', 'forest', 'light'],
  ['volcano-dark', 'volcano', 'dark'],
  ['himalaya-light', 'himalaya', 'light'],
];

async function open(page: Page, th: string, mode: string) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, {
    data: seedData(),
    settings: seedSettings(),
    extra: {
      dl_wp2_ci_skip: TODAY,
      daily_log_tip_pour: '1',
      daily_log_morning_v1: TODAY,
      daily_log_theme_v1: th,
      daily_log_ds_v1: JSON.stringify({ mode }),
    },
  });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(600);
}

/** How many 844-high screens the tallest scrolling part inside `root` is. */
const length = (page: Page, root: string) =>
  page.evaluate(
    ([sel, h]) => {
      const r = document.querySelector(sel as string) as HTMLElement | null;
      if (!r) return 0;
      let best = r.scrollHeight;
      for (const el of [r, ...Array.from(r.querySelectorAll<HTMLElement>('*'))]) {
        const oy = getComputedStyle(el).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && el.clientHeight > 200) best = Math.max(best, el.scrollHeight);
      }
      return Math.round((best / (h as number)) * 100) / 100;
    },
    [root, H] as const,
  );

const tab = (n: string) => async (p: Page) => {
  await p.locator(`#tabbar [data-tab="${n}"]`).click();
  await p.waitForTimeout(900);
};

// name, the screen's root, how to get there (null when this build has no such screen)
const SCREENS: [string, string, (p: Page) => Promise<boolean>][] = [
  ['home', '#main-screen', async () => true],
  ['history', '#history-screen', async (p) => (await tab('history')(p), true)],
  [
    'more',
    '#more-page',
    async (p) => {
      if (!(await p.locator('#tabbar [data-tab="more"]').count())) return false;
      await tab('more')(p);
      return true;
    },
  ],
  [
    'settings',
    '#settings-modal',
    async (p) => {
      await toSettings(p);
      await expect(p.locator('#settings-modal')).toBeVisible();
      await p.waitForTimeout(700);
      return true;
    },
  ],
  [
    'plus',
    '#qa-modal',
    async (p) => {
      await p.locator('#tabbar [data-tab="add"]').click();
      await expect(p.locator('#qa-modal')).toBeVisible();
      await p.waitForTimeout(600);
      return true;
    },
  ],
];

test.describe('simpler screens shots', () => {
  test.skip(!DIR, 'set SIMPLER_DIR to save the pictures');
  test.use({ viewport: { width: 390, height: H } });

  for (const [combo, th, mode] of COMBOS)
    test(`screens and lengths, ${combo}`, async ({ page }) => {
      test.setTimeout(120_000);
      page.on('dialog', (d) => d.dismiss());
      fs.mkdirSync(DIR, { recursive: true });
      const lengths: Record<string, number> = {};
      for (const [name, root, go] of SCREENS) {
        await open(page, th, mode);
        if (!(await go(page))) continue;
        lengths[name] = await length(page, root);
        await page.screenshot({ path: path.join(DIR, `simpler-${name}-${combo}-${TAG}.png`) });
      }
      fs.writeFileSync(path.join(DIR, `simpler-lengths-${combo}-${TAG}.json`), JSON.stringify(lengths, null, 1));
    });
});
