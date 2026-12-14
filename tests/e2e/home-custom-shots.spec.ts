import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { FIXED_NOW } from './parity';
import { openSignedIn } from './helpers';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

// Home part of "Simpler screens and More tab": the whole Home page (scrolled) and the Customise Home sheet,
// at 390 x 844, for the owner to look at. CI saves test-results/parity to the parity-shots-<branch> branch.
const DIR = process.env.SIMPLER_DIR || (process.env.CI ? 'test-results/parity' : '');
const TAG = process.env.SIMPLER_TAG || 'before';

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
  await page.waitForTimeout(900);
}

test.describe('home shots', () => {
  test.skip(!DIR, 'set SIMPLER_DIR to save the pictures');
  test.use({ viewport: { width: 390, height: 844 } });

  for (const [combo, th, mode] of COMBOS)
    test(`whole Home and Customise Home, ${combo}`, async ({ page }) => {
      test.setTimeout(90_000);
      page.on('dialog', (d) => d.dismiss());
      fs.mkdirSync(DIR, { recursive: true });
      await open(page, th, mode);
      await page.screenshot({ path: path.join(DIR, `simpler-homefull-${combo}-${TAG}.png`), fullPage: true });
      if (await page.locator('#hx-customise').count()) {
        await page.locator('#hx-customise').click();
        await expect(page.locator('#hx-custom-sheet')).toBeVisible();
        await page.waitForTimeout(700);
        await page.screenshot({ path: path.join(DIR, `simpler-homecustom-${combo}-${TAG}.png`) });
      }
    });
});
