import { expect, test } from '@playwright/test';
import { openFromPlus, openSignedIn } from './helpers';
import { NOW, trackSeed } from './track-seed';

// The new tracking features end to end, without a reload: every change shows at once on Home, History and the
// sheets, and stays after a reload (saved like the rest of the app's data).
const BASE = process.env.TK_BASE || 'http://localhost:4173/';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
  const s = trackSeed();
  await openSignedIn(page, { data: s.data, settings: s.settings }, BASE);
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
});

test('the weekly review shows on Sunday evening, written from the numbers when AI is off', async ({ page }) => {
  await expect(page.locator('#tk-rv-well')).not.toBeEmpty({ timeout: 10000 });
  await expect(page.locator('#tk-review')).toContainText('Written from your numbers.');
});

test('a medicine dose tick counts the stock down and shows running low', async ({ page }) => {
  const omega = page.locator('#tk-meds [data-dose^="m-o"] .ds-tick');
  await expect(page.locator('#tk-low')).toContainText('Omega 3: 4 left');
  await omega.click();
  await expect(page.locator('#tk-low')).toContainText('Omega 3: 3 left');
  await expect(page.locator('#tk-meds .tk-more')).toContainText('2 of 2');
  await omega.click();
  await expect(page.locator('#tk-low')).toContainText('Omega 3: 4 left');
});

test('habits: tick on Home, see it in the sheet; the freeze keeps the walk streak', async ({ page }) => {
  await expect(page.locator('#tk-habits .tk-row')).toHaveCount(2); // Sunday: walk and yoga
  await expect(page.locator('#tk-habits .tk-frozen')).toHaveCount(1);
  await page.locator('#tk-habits .tk-row', { hasText: 'Yoga' }).locator('.ds-tick').click();
  await expect(page.locator('#tk-habits .tk-more')).toContainText('2 of 2');
  await page.locator('#tk-habits .tk-more').click();
  await expect(page.locator('#tk-habits-sheet.open .tk-row.is-done')).toHaveCount(2);
});

test('weight saves from the + sheet and Insights shows the trend lines', async ({ page }) => {
  await openFromPlus(page, 'weight');
  await page.locator('#tk-w-kg').fill('72.2');
  await page.locator('#tk-w-save').click();
  await expect(page.locator('#tk-w-kg')).toHaveValue('');
  await page.locator('#tk-w-done').click();
  await page.locator('#tabbar .tab[data-tab="settings"]').click();
  await page.locator('.sq-tile[data-go="open-insights-btn"]').click();
  await expect(page.locator('#tk-ins-weight')).toContainText('less than last month');
  await page.locator('#tr-seg').getByText('Sleep', { exact: true }).click();
  await expect(page.locator('#tk-ins-lines li')).toHaveCount(3);
});

test('caffeine and favourite meals log with one tap and show in History', async ({ page }) => {
  await page.locator('#tabbar [data-tab="add"]').click();
  await expect(page.locator('#qa-favs .qa-fav').first()).toHaveText('Dal rice');
  await page.locator('.tk-caf-btn[data-caf="coffee"]').click();
  await expect(page.locator('.ds-toast, #toast').first()).toContainText('after 4 pm');
  await page.locator('#tabbar .tab[data-tab="history"]').click();
  await page.locator('.hist-d[data-k="2026-12-13"]').click();
  await expect(page.locator('#p5-caf')).toHaveText('2 cups of caffeine, last at 7:30 pm');
  await page.reload();
  await page.locator('#tabbar .tab[data-tab="history"]').click();
  await page.locator('.hist-d[data-k="2026-12-13"]').click();
  await expect(page.locator('#p5-caf')).toHaveText('2 cups of caffeine, last at 7:30 pm');
});
