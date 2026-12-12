import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { FIXED_NOW } from './parity';
import { seed } from './seed-settings';

// Dev-only design kit gallery: opened the real way (Settings, 5 taps on the version), then pictured in
// three theme and mode pairs. The pictures go to test-results/parity/gallery-<theme>-<mode>-<n>.png,
// one per screen height, so every component is seen.
const DIR = 'test-results/parity';

async function openGallery(page: Page) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, seed());
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await page.locator('.tab[data-tab="settings"]').click();
  await expect(page.locator('#settings-modal')).toHaveClass(/\bopen\b/);
  const ver = page.locator('#app-build');
  await ver.scrollIntoViewIfNeeded();
  const build = await ver.textContent();
  for (let i = 0; i < 5; i++) await ver.click();
  await expect(page.locator('#gallery')).toBeVisible({ timeout: 15000 });
  // the taps opened the gallery and did not update the app
  await page.waitForTimeout(900);
  await expect(ver).toHaveText(build || '');
}

async function shootAll(page: Page, theme: string, mode: string) {
  const g = page.locator('#gallery');
  await g.evaluate((el) => el.scrollTo(0, 0));
  await page.locator(`#sw-theme button[value="${theme}"]`).click();
  await page.locator(`#sw-mode button[value="${mode}"]`).click();
  await expect(g).toHaveAttribute('data-theme', theme);
  await expect(g).toHaveAttribute('data-mode', mode);
  await page.waitForTimeout(400);
  const { total, view } = await g.evaluate((el) => ({ total: el.scrollHeight, view: el.clientHeight }));
  // keep a strip of overlap under the sticky bar so nothing falls between two pictures
  const stepPx = Math.max(200, view - 120);
  let n = 0;
  for (let y = 0; n < 40; y += stepPx) {
    const top = Math.min(y, total - view);
    await g.evaluate((el, t) => el.scrollTo(0, t), top);
    await page.waitForTimeout(250);
    n++;
    await page.screenshot({
      path: `${DIR}/gallery-${theme}-${mode}-${String(n).padStart(2, '0')}.png`,
      animations: 'disabled',
    });
    if (top >= total - view) break;
  }
  expect(n).toBeGreaterThan(3);
}

test('gallery opens from 5 taps on the version and shows every component in three themes', async ({ page }) => {
  test.setTimeout(180_000);
  mkdirSync(DIR, { recursive: true });
  await openGallery(page);
  for (const id of [
    'g-tokens',
    'g-icons',
    'g-buttons',
    'g-cards',
    'g-chips',
    'g-inputs',
    'g-controls',
    'g-tiles',
    'g-settings',
    'g-layout',
    'g-week',
    'g-swipe',
    'g-badge',
    'g-mood',
    'g-motion',
    'g-home',
  ]) {
    await expect(page.locator('#' + id)).toHaveCount(1);
  }
  // the switcher is scoped to the gallery: the app behind it keeps its own theme
  const bodyClass = await page.locator('body').getAttribute('class');
  await shootAll(page, 'forest', 'light');
  await shootAll(page, 'volcano', 'dark');
  await shootAll(page, 'himalaya', 'light');
  expect(await page.locator('body').getAttribute('class')).toBe(bodyClass);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ds_gallery_v1') || '{}'))).toEqual({
    theme: 'himalaya',
    mode: 'light',
  });
  // close goes back to Settings
  await page.locator('#gallery-close').click();
  await expect(page.locator('#gallery')).toHaveCount(0);
  await expect(page.locator('#settings-modal')).toHaveClass(/\bopen\b/);
});
