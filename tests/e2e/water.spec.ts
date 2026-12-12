import { expect, test, type Page } from '@playwright/test';
import { FIXED_NOW } from './parity';
import { openSignedIn } from './helpers';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

// Functional checks of the NEW Water view and water sheets, at the fixed parity clock (Sat 12 Dec 2026, 10:18).
const extra = { dl_wp2_ci_skip: TODAY, daily_log_tip_pour: '1', daily_log_morning_v1: TODAY };
const day = { profile: { wake: '06:30', bed: '22:30' } };

async function open(page: Page, settings: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, { data: seedData(), settings: seedSettings(settings), extra });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await page.locator('.tab[data-tab="water"]').click();
  await expect(page.locator('#tank')).toBeVisible();
}

test('the tank shows today and a quick button adds water', async ({ page }) => {
  await open(page);
  await expect(page.locator('#tank-ml')).toHaveText('500');
  // The number counts up with GSAP, whose ticker reads Date.now(). setFixedTime stops Date.now(), so the tween would
  // never move past its first frame; let the clock run on from the same moment for the count-up.
  await page.clock.setSystemTime(FIXED_NOW);
  await expect(page.locator('#tank-sub')).toHaveText('2000 ml to go of 2500');
  await page.locator('#tank-quick .quick-btn').nth(2).click();
  await expect(page.locator('#toast')).toHaveText('Added 250 ml');
  await expect(page.locator('#tank-sub')).toHaveText('1750 ml to go of 2500');
  await expect(page.locator('#tank-ml')).toHaveText('750');
});

test('holding a quick button changes it', async ({ page }) => {
  await open(page);
  const b = page.locator('#tank-quick .quick-btn').nth(0);
  const r = await b.boundingBox();
  if (!r) throw new Error('no quick button');
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  await expect(page.locator('#qk-modal.open .sheet-title')).toHaveText('Change this button');
  await page.locator('#qk-body [data-v="300"]').click();
  await page.locator('#qk-body [data-qk="save"]').click();
  await expect(page.locator('#toast')).toHaveText('Button set to +300 ml');
  await expect(page.locator('#tank-quick .quick-btn').nth(0)).toHaveText('+300');
});

test('drag up on the tank pours water', async ({ page }) => {
  await open(page);
  const t = await page.locator('#tank').boundingBox();
  if (!t) throw new Error('no tank');
  const x = t.x + t.width * 0.3;
  const y = t.y + t.height * 0.35;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(450);
  await page.mouse.move(x, y - t.height * 0.3, { steps: 8 });
  await expect(page.locator('#tank .pour-tip')).toContainText('ml');
  await page.mouse.up();
  await expect(page.locator('#toast')).toContainText('Added');
});

test('a bottle: set the size, start it, finish it', async ({ page }) => {
  await open(page);
  await page.locator('#tank-bottle [data-bt="setup"]').click();
  await page.locator('#bt-body [data-sz="500"]').click();
  await page.locator('#bt-save').click();
  await expect(page.locator('#toast')).toHaveText('Bottle started at 10:18');
  await page.locator('#tank-bottle [data-bt="finish"]').click();
  await expect(page.locator('#bt-title')).toHaveText('Finish bottle');
  await page.locator('#bt-from').fill('09:00');
  await expect(page.locator('#bt-prev')).toContainText('sips of about 100 ml');
  await page.locator('#bt-drank').click();
  await expect(page.locator('#toast')).toHaveText('Logged 500 ml in 5 parts');
});

test('the dynamic plan card logs the next sip and the water walk opens the full day', async ({ page }) => {
  await open(page, day);
  await expect(page.locator('#wp2-plan')).toBeVisible();
  await expect(page.locator('#wt-card')).toBeVisible();
  await page.locator('#wt-open').click();
  await expect(page.locator('#wt-modal.open #wt-sh-t')).toHaveText('Today’s water plan');
  await page.keyboard.press('Escape');
  await expect(page.locator('#wt-modal.open')).toHaveCount(0);
  const log = page.locator('#wp2-plan [data-w2="log"]');
  if (await log.count()) {
    await log.click();
    await expect(page.locator('#toast')).toContainText('Added');
  }
});

test('the older water plan: make a plan from the card, then turn it off', async ({ page }) => {
  await open(page, { ...day, wp2: { on: false } });
  await page.locator('#wp-card').click();
  await expect(page.locator('#wp-modal.open .sheet-title')).toHaveText('Your water plan');
  await page.locator('#wp-body [data-wp="save"]').click();
  await expect(page.locator('#wp-modal.open .sheet-title')).toHaveText('Water plan');
  await expect(page.locator('#wp-tl')).toBeVisible();
  await page.locator('#wp-body [data-wp="edit"]').first().click();
  await page.locator('#wp-body [data-wp="off"]').click();
  await expect(page.locator('#toast')).toHaveText('Water plan turned off');
});

test('Water sizes refuses a bad size', async ({ page }) => {
  await open(page);
  await page.locator('.tab[data-tab="settings"]').click();
  await page.locator('#set-wsz-row').click();
  await expect(page.locator('#ws-modal.open .sheet-title')).toHaveText('Water sizes');
  await page.locator('#ws-body input[data-k="cup"]').fill('5');
  await page.locator('#ws-body [data-ws="save"]').click();
  await expect(page.locator('#toast')).toHaveText('Each size must be between 10 and 2000 ml');
});
