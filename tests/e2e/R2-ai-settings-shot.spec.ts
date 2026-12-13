import { expect, test } from '@playwright/test';
import { openSignedIn } from './helpers';
import { seed } from './seed-add';

// Picture of the AI settings sheet for the owner. Only runs when R2_SHOTS_DIR is set.
const DIR = process.env.R2_SHOTS_DIR || '';
const TAG = process.env.R2_TAG || 'after';
const BASE = process.env.R2_BASE || 'http://localhost:4173/';
test.skip(!DIR, 'set R2_SHOTS_DIR to take the picture');
for (const [combo, theme, mode] of [
  ['forest-light', 'forest', 'light'],
  ['volcano-dark', 'volcano', 'dark'],
  ['himalaya-light', 'himalaya', 'light'],
]) {
  test(`ai-settings ${combo} ${TAG}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-12T10:18:00'));
    const s = seed();
    await openSignedIn(
      page,
      {
        data: s.data,
        settings: s.settings,
        extra: { daily_log_theme_v1: theme, daily_log_ds_v1: JSON.stringify({ mode }) },
      },
      BASE,
    );
    await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
    await page.locator('#tabbar [data-tab="add"]').click();
    await page.locator('#qa-ask .go').click();
    await expect(page.locator('#chat-modal.open #chat-input')).toBeVisible();
    await page.locator('#ai-menu-btn').click();
    await page.locator('#ai-menu [data-v3="settings"]').click();
    await expect(page.locator('#ai-more')).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${DIR}/ai-settings__${combo}__${TAG}.png` });
  });
}
