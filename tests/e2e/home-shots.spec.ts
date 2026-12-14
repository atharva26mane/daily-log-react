/// <reference lib="dom" />
// (DOM types for the functions that run in the page, inside page.evaluate.)
// Screenshots for the owner, old app (PR #15, Home built from the design kit) next to the new app: Home (top and
// scrolled to the bottom), Water, History, Settings and the + sheet, in Forest light, Volcano dark and Himalaya
// light, at 390 x 844. Same seed and clock as the old app's scripts/p2-shots.js. Saved to test-results/parity/
// (CI copies them to the parity-shots branches). No pixel assertion.
import { expect, test, type Page } from '@playwright/test';
import { hasOld, NEW_URL, OLD_URL } from './parity';
import { openP2 } from './seed-p2';
import { toSettings } from './helpers';

const COMBOS = [
  ['forest', 'light'],
  ['volcano', 'dark'],
  ['himalaya', 'light'],
] as const;

const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `test-results/parity/${name}.png` });
};
const tab = async (page: Page, n: string) => {
  if (n === 'settings') {
    // Settings opens from More in the new app, and from its own tab in the old one.
    await toSettings(page);
    await page.waitForTimeout(400);
    return;
  }
  await page.locator(`#tabbar [data-tab="${n}"]`).click();
  await expect(page.locator(`#tabbar [data-tab="${n}"]`)).toHaveClass(/\bon\b/);
};
const scrollTo = (page: Page, y: number) =>
  page.evaluate((v) => {
    const all = [document.scrollingElement, ...Array.from(document.querySelectorAll('#main-screen, .screen'))];
    for (const e of all) if (e) e.scrollTop = v;
    window.scrollTo(0, v);
  }, y);

for (const [th, mode] of COMBOS)
  for (const which of ['old', 'new'] as const)
    test(`home shots: ${th} ${mode} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      test.setTimeout(90_000);
      page.on('dialog', (d) => d.dismiss());
      await openP2(page, { url: which === 'old' ? OLD_URL : NEW_URL, theme: th, mode });
      await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
      await expect(page.locator('#hx-next')).toBeVisible({ timeout: 15000 });
      await page.waitForTimeout(1200);
      const n = (s: string) => `p2-${s}-${th}-${mode}-${which}`;
      await shot(page, n('home-top'));
      await scrollTo(page, 1e6);
      await shot(page, n('home-bottom'));
      await scrollTo(page, 0);
      for (const t of ['water', 'history', 'settings']) {
        await tab(page, t);
        await scrollTo(page, 0);
        await shot(page, n(t));
      }
      await tab(page, 'home');
      await page.locator('#tabbar [data-tab="add"]').click();
      await expect(page.locator('#qa-modal')).toBeVisible();
      await page.waitForTimeout(400);
      await shot(page, n('plus'));
    });
