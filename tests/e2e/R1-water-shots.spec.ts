/// <reference lib="dom" />
// Screenshots of the Water tab for the owner (390 x 844): Forest light, Volcano dark, Himalaya light, in the
// states of the Water redesign. Saved to test-results/water/<tag>-<state>-<theme>.png. Tag = env WATER_TAG.
// No pixel assertion.
import { expect, test, type Page } from '@playwright/test';
import { openP2, p2Data, p2Settings } from './seed-p2';

const COMBOS = [
  ['forest', 'light'],
  ['volcano', 'dark'],
  ['himalaya', 'light'],
] as const;
const TAG = process.env.WATER_TAG || 'after';
const day = { profile: { wake: '06:30', bed: '22:30', goals: [] } };

const STATES: [string, () => Record<string, unknown>, Record<string, unknown>?][] = [
  ['plan2', () => p2Settings(day)],
  ['none', () => p2Settings({ wp2: { on: false } })],
  ['plan1', () => p2Settings({ wp2: { on: false }, waterPlan: { on: true, gap: 20, remind: 'all', acts: [] } })],
  [
    'bottle',
    () =>
      p2Settings({
        bottle: { size: 750 },
        bottleOpen: { start: new Date(2026, 11, 11, 9, 30).getTime(), size: 750 },
      }),
  ],
];

const scrollTo = (page: Page, y: number) =>
  page.evaluate((v) => {
    const all = [document.scrollingElement, ...Array.from(document.querySelectorAll('#main-screen, .screen'))];
    for (const e of all) if (e) e.scrollTop = v;
    window.scrollTo(0, v);
  }, y);

for (const [th, mode] of COMBOS)
  for (const [name, settings] of STATES)
    test(`water shots: ${name} ${th} ${mode}`, async ({ page }) => {
      test.setTimeout(90_000);
      page.on('dialog', (d) => d.dismiss());
      await openP2(page, { theme: th, mode, settings: settings(), data: p2Data() });
      await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
      await page.locator('#tabbar [data-tab="water"]').click();
      await expect(page.locator('#tank')).toBeVisible();
      await page.waitForTimeout(1500);
      for (const [i, y] of [0, 640, 1280].entries()) {
        await scrollTo(page, y);
        await page.waitForTimeout(400);
        await page.screenshot({ path: `test-results/water/${TAG}-${name}-${th}-${i}.png` });
      }
    });

// the Track signal page and the water plan sheet
for (const [th, mode] of COMBOS)
  test(`water shots: signal ${th} ${mode}`, async ({ page }) => {
    test.setTimeout(90_000);
    await openP2(page, { theme: th, mode, settings: p2Settings(day), data: p2Data() });
    await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
    await page.locator('#tabbar [data-tab="add"]').click();
    await page.locator('#qa-sig').click();
    await expect(page.locator('#ts-modal.open #ts-title')).toHaveText('Track signal');
    await page.locator('#ts-body [data-ts="urine"][data-v="4"]').click();
    await page.locator('#ts-body [data-ts="mood"][data-v="3"]').click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `test-results/water/${TAG}-signal-${th}-0.png` });
    await page.evaluate(() => (document.getElementById('ts-body') as HTMLElement).scrollTo(0, 9999));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/water/${TAG}-signal-${th}-1.png` });
    await page.locator('#ts-bar .ts-save').click();
    await expect(page.locator('#ts-body .ts-done')).toBeVisible();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `test-results/water/${TAG}-signal-${th}-2.png` });
  });
