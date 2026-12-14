import { expect, test, type Page } from '@playwright/test';
import { FIXED_NOW } from './parity';
import { openAdvanced, openSignedIn, toSettings } from './helpers';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

// Ask "Simpler screens and More tab", part 6: each thing lives in one place.
// Weekly summary: Insights only. Friends: the Home row and More. Theme, AI and Backup: once each, in Settings.
// Reminders: one sheet, added from + and managed from More.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, {
    data: seedData(),
    settings: seedSettings(),
    extra: { dl_wp2_ci_skip: TODAY, daily_log_tip_pour: '1', daily_log_morning_v1: TODAY },
  });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
});

const visibleText = (page: Page, re: RegExp) =>
  page.locator('button:visible, a:visible, [role="button"]:visible').filter({ hasText: re }).count();

test('weekly summary is in Insights only', async ({ page }) => {
  await expect(page.locator('#hx-weekly, #wk-card')).toHaveCount(0);
  await page.locator('#tabbar [data-tab="history"]').click();
  await expect(page.locator('#wk-hist')).toHaveCount(0);
  await page.locator('#tabbar [data-tab="more"]').click();
  await page.locator('#more-insights').click();
  await page.locator('#ins-see-week').click();
  await expect(page.locator('#wk-modal')).toHaveClass(/\bopen\b/);
});

test('Friends: the slim Home row and More, nowhere else', async ({ page }) => {
  await expect(page.locator('#hx-friends')).toBeVisible();
  await page.locator('#tabbar [data-tab="more"]').click();
  await expect(page.locator('#more-friends')).toBeVisible();
  await toSettings(page);
  await openAdvanced(page);
  expect(await visibleText(page, /friends|leaderboard/i)).toBe(0);
  await page.locator('#tabbar [data-tab="add"]').click();
  await expect(page.locator('#qa-modal')).toHaveClass(/\bopen\b/);
  expect(
    await page
      .locator('#qa-modal')
      .filter({ hasText: /leaderboard/i })
      .count(),
  ).toBe(0);
});

test('Theme, AI and Backup: one row each in Settings, not in the AI chat menu', async ({ page }) => {
  await toSettings(page);
  await openAdvanced(page);
  for (const id of ['#set-theme-row', '#set-ai-row', '#set-backup-row']) await expect(page.locator(id)).toHaveCount(1);
  expect(await visibleText(page, /^\s*Theme/)).toBe(1);
  expect(await visibleText(page, /^\s*Backup/)).toBe(1);
  await page.locator('#tabbar [data-tab="add"]').click();
  await page.locator('#qa-ask .go').click();
  await expect(page.locator('#chat-modal.open #chat-input')).toBeVisible();
  await page.locator('#ai-menu-btn').click();
  await expect(page.locator('#ai-menu')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#ai-menu').getByText('AI settings')).toHaveCount(0);
});

test('Reminders: one sheet, added from + and managed from More, not in Settings', async ({ page }) => {
  await toSettings(page);
  await expect(page.locator('#set-rem-row')).toHaveCount(0);
  await expect(page.locator('#set-alerts-row')).toBeVisible();
  // + opens the sheet at its add form
  await page.locator('#tabbar [data-tab="add"]').click();
  await page.locator('#qa-modal .qa-t[data-qa="reminder"]').click();
  await expect(page.locator('#rem-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#rem-label')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#rem-modal')).not.toHaveClass(/\bopen\b/);
  // More opens the same sheet at the top, to manage
  await page.locator('#tabbar [data-tab="more"]').click();
  await page.locator('#more-reminders').click();
  await expect(page.locator('#rem-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#rem-label')).not.toBeFocused();
});
