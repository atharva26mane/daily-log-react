import { expect, test } from '@playwright/test';
import { FIXED_NOW } from './parity';
import { openSignedIn } from './helpers';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

// Counters: make one from More, tap, undo; the same card on Home.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, {
    data: seedData(),
    settings: seedSettings(),
    extra: { dl_wp2_ci_skip: TODAY, daily_log_tip_pour: '1', daily_log_morning_v1: TODAY },
  });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
});

test('create from More, tap and undo on Home and More', async ({ page }) => {
  await expect(page.locator('#cn-home')).toHaveCount(0);
  await page.locator('#tabbar [data-tab="more"]').click();
  await page.locator('#more-counts').click();
  await page.locator('#cn-new').click();
  await page.getByRole('button', { name: 'Bad words' }).click();
  await page.locator('#cn-save').click();
  await expect(page.locator('#counter-modal .cn-board')).toBeVisible();
  const today = page.locator('#counter-modal .cn-hist tbody tr').first().locator('td').first();
  await expect(today).toHaveText('0');
  await page.locator('#counter-modal #cn-look [value="tune"]').click();
  await expect(page.locator('#counter-modal #cn-look [value="tune"]')).toHaveAttribute('aria-checked', 'true');
  // Back (Escape) steps: board, then list
  await page.keyboard.press('Escape');
  await expect(page.locator('#counter-modal .sheet')).toHaveCount(0);
  await expect(page.locator('#counts-modal .cn-row')).toContainText('Stopped myself 0');
  await page.keyboard.press('Escape');
  await expect(page.locator('#more-counts')).toBeVisible();

  await page.locator('#tabbar [data-tab="home"]').click();
  const mark = page.locator('#cn-home .cn-mark').first();
  await mark.click();
  await expect(mark.locator('b')).toHaveText('1');
  await page.locator('.ds-toast-act').last().click();
  await expect(mark.locator('b')).toHaveText('0');

  await mark.click();
  await page.locator('#tabbar [data-tab="more"]').click();
  await page.locator('#more-counts').click();
  await expect(page.locator('#counts-modal .cn-row')).toContainText('Stopped myself 1');
  await page.locator('#counts-modal .cn-row').click();
  await page.locator('#cn-delete').click();
  await expect(page.locator('#counts-modal .cn-row')).toHaveCount(0);
  await page.locator('.ds-toast-act').last().click();
  await expect(page.locator('#counts-modal .cn-row')).toContainText('Stopped myself 1');
});
