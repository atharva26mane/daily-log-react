import { expect, test } from '@playwright/test';
import { FIXED_NOW } from './parity';
import { openSignedIn } from './helpers';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

// Ask "Simpler screens and More tab", part 4: the tab bar is Home, Water, +, History, More. More lists the
// other places, and Settings opens from its bottom row with More still lit.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, {
    data: seedData(),
    settings: seedSettings(),
    extra: { dl_wp2_ci_skip: TODAY, daily_log_tip_pour: '1', daily_log_morning_v1: TODAY },
  });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
});

test('the tab bar is Home, Water, +, History, More', async ({ page }) => {
  const tabs = await page
    .locator('#tabbar [data-tab]')
    .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.tab));
  expect(tabs).toEqual(['home', 'water', 'add', 'history', 'more']);
});

test('More lists every place once, Settings last; no sideways scroll', async ({ page }) => {
  await page.locator('#tabbar [data-tab="more"]').click();
  await expect(page.locator('#more-page')).toBeVisible();
  await expect(page.locator('#tabbar [data-tab="more"]')).toHaveClass(/\bon\b/);
  const ids = await page.locator('#more-page [id^="more-"]').evaluateAll((els) => els.map((e) => e.id));
  expect(ids.filter((i) => i !== 'more-page')).toEqual([
    'more-insights',
    'more-plans',
    'more-snippets',
    'more-forest',
    'more-friends',
    'more-reminders',
    'more-meds',
    'more-habits',
    'more-weight',
    'more-counts',
    'more-share',
    'more-invite',
    'more-settings',
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test('a More tile opens its sheet over More', async ({ page }) => {
  await page.locator('#tabbar [data-tab="more"]').click();
  await page.locator('#more-plans').click();
  await expect(page.locator('#plan-modal')).toBeVisible();
  await expect(page.locator('#tabbar [data-tab="more"]')).toHaveClass(/\bon\b/);
});

test('Settings opens from More, keeps More lit, and closing it goes back to More', async ({ page }) => {
  await page.locator('#tabbar [data-tab="more"]').click();
  await page.locator('#more-settings').click();
  await expect(page.locator('#settings-modal')).toBeVisible();
  await expect(page.locator('#tabbar [data-tab="more"]')).toHaveClass(/\bon\b/);
  await page.locator('#set-back-more').click();
  await expect(page.locator('#settings-modal')).toHaveCount(0);
  await expect(page.locator('#more-page')).toBeVisible();
});

test('the old Settings button (header, hidden on Home today) opens More > Settings', async ({ page }) => {
  await page.locator('#open-settings-btn').dispatchEvent('click');
  await expect(page.locator('#settings-modal')).toBeVisible();
  await expect(page.locator('#tabbar [data-tab="more"]')).toHaveClass(/\bon\b/);
  await page.locator('#tabbar [data-tab="home"]').click();
  await expect(page.locator('#settings-modal')).toHaveCount(0);
  await expect(page.locator('#hx-next')).toBeVisible();
});
