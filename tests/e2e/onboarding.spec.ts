import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { FIXED_NOW } from './parity';
import { seed, seedFirstRun } from './seed-plans';

// Onboarding on the new app: opens by itself for a new person, saves the plan, Skip all, and not for others.
async function start(page: Page, s: ReturnType<typeof seedFirstRun>) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, s);
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
}
const settings = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}') as Record<string, unknown>);

test('opens for a new person and saves the plan', async ({ page }) => {
  await start(page, seedFirstRun());
  await expect(page.locator('#onb')).toBeVisible({ timeout: 5000 });
  await page.locator('#o-name').fill('Atharva');
  await page.locator('#onb-next').click();
  await page.locator('[data-g="water"]').click();
  await page.locator('#onb-next').click(); // body (no rank with one goal)
  await page.locator('#o-w').fill('80');
  await expect(page.locator('#o-w-v')).toContainText('80');
  for (let i = 0; i < 4; i++) await page.locator('#onb-next').click();
  await expect(page.locator('.onb-h')).toHaveText('Your plan, Atharva');
  await expect(page.locator('#p-wv')).toHaveText('3000');
  await page.locator('#p-wm').click();
  await expect(page.locator('#p-wv')).toHaveText('2750');
  await page.locator('#onb-next').click();
  await expect(page.locator('#onb')).toBeHidden();
  await expect(page.locator('#toast')).toHaveText('Your plan is ready');
  const s = await settings(page);
  expect(s.onboarded).toBe('done');
  expect(s.name).toBe('Atharva');
  expect(s.waterTarget).toBe(2750);
});

test('Skip all closes it and it does not come back', async ({ page }) => {
  await start(page, seedFirstRun());
  await expect(page.locator('#onb')).toBeVisible({ timeout: 5000 });
  await page.locator('#onb-skipall').click();
  await expect(page.locator('#onb')).toBeHidden();
  expect((await settings(page)).onboarded).toBe('skipped');
  await page.reload();
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1200);
  await expect(page.locator('#onb')).toBeHidden();
});

test('does not open for someone who already logged; marks them existing', async ({ page }) => {
  const s = seed(false);
  delete (s.settings as Record<string, unknown>).onboarded;
  await start(page, s);
  await page.waitForTimeout(1500);
  await expect(page.locator('#onb')).toBeHidden();
  expect((await settings(page)).onboarded).toBe('existing');
});
