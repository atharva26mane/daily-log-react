import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { FIXED_NOW } from './parity';
import { openSignedIn } from './helpers';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

// "Share today" (ask "Simpler screens and More tab", part 7): More > Share today opens a preview of a 1080 x 1350
// picture in the current theme, with Share and Save to gallery (a download on the website). In CI the picture of
// each theme and the preview go to test-results/parity for the owner to look at.
const DIR = process.env.SIMPLER_DIR || (process.env.CI ? 'test-results/parity' : '');
const COMBOS: [string, string, string][] = [
  ['forest-light', 'forest', 'light'],
  ['volcano-dark', 'volcano', 'dark'],
  ['himalaya-light', 'himalaya', 'light'],
];

async function open(page: Page, th = 'forest', mode = 'light') {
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
  await page.locator('#tabbar [data-tab="more"]').click();
  await page.locator('#more-share').click();
  await expect(page.locator('#share-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#share-img')).toBeVisible({ timeout: 10000 });
}

test('More > Share today: a 1080 x 1350 picture with Share and Save to gallery', async ({ page }) => {
  await open(page);
  const size = await page.locator('#share-img').evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]);
  expect(size).toEqual([1080, 1350]);
  await expect(page.locator('#share-go')).toBeEnabled();
  await expect(page.locator('#share-save')).toHaveText('Save to gallery');
  const dl = page.waitForEvent('download');
  await page.locator('#share-save').click();
  expect((await dl).suggestedFilename()).toBe(`daily-log-today-${TODAY}.png`);
  await page.locator('#share-close').click();
  await expect(page.locator('#share-modal')).not.toHaveClass(/\bopen\b/);
});

test('Share on a browser with a file share sheet sends the picture as a file', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __shared: unknown[] };
    w.__shared = [];
    Object.assign(navigator, {
      canShare: () => true,
      share: async (o: { files: File[] }) => {
        w.__shared.push(o.files.map((f) => [f.name, f.type, f.size]));
      },
    });
  });
  await open(page);
  await page.locator('#share-go').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length)).toBe(1);
  const [[name, type, size]] = (await page.evaluate(
    () => (window as unknown as { __shared: unknown[][] }).__shared[0],
  )) as [string, string, number][];
  expect([name, type]).toEqual([`daily-log-today-${TODAY}.png`, 'image/png']);
  expect(size).toBeGreaterThan(10_000);
});

test.describe('share today pictures', () => {
  test.skip(!DIR, 'set SIMPLER_DIR to save the pictures');
  test.use({ viewport: { width: 390, height: 844 } });
  for (const [combo, th, mode] of COMBOS)
    test(`picture and preview, ${combo}`, async ({ page }) => {
      fs.mkdirSync(DIR, { recursive: true });
      await open(page, th, mode);
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(DIR, `simpler-share-${combo}-after.png`) });
      const dl = page.waitForEvent('download');
      await page.locator('#share-save').click();
      await (await dl).saveAs(path.join(DIR, `simpler-sharecard-${combo}-after.png`));
    });
});
