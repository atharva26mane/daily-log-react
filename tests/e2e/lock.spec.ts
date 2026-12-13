import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { FIXED_NOW } from './parity';
import { LOCK_KEY, lockValue, PIN } from './seed-lock';
import { seed } from './seed-settings';

// PIN lock flows on the new app: set a PIN in Settings, reload, locked, wrong PIN, right PIN opens; change and off.
async function start(page: Page, extra: Record<string, string> = {}) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, { ...seed(), extra });
  await expect(page.locator('#tabbar')).toBeAttached({ timeout: 15000 });
}
async function lockSheet(page: Page) {
  await page.locator('.tab[data-tab="settings"]').click();
  await expect(page.locator('#settings-modal')).toHaveClass(/\bopen\b/);
  await page.locator('#set-lock-row').click();
  await expect(page.locator('#lock-modal')).toHaveClass(/\bopen\b/);
}
const pad = async (page: Page, pin: string) => {
  for (const k of pin) await page.locator(`#lk-pad [data-k="${k}"]`).click();
};

test('set a PIN, reload: locked; wrong PIN counts; right PIN opens', async ({ page }) => {
  await start(page);
  await expect(page.locator('#lock-screen')).toBeHidden();
  await lockSheet(page);
  await expect(page.locator('#lk-sw')).not.toBeChecked();
  await page.locator('#lk-sw').locator('xpath=ancestor::label[1]').click();
  await expect(page.locator('#lock-screen')).toBeVisible();
  await expect(page.locator('#lk-title')).toHaveText('Choose a 4-digit PIN');
  await expect(page.locator('#lk-cancel')).toBeVisible();
  await expect(page.locator('#lk-forgot')).toBeHidden();
  await pad(page, '1357');
  await expect(page.locator('#lk-title')).toHaveText('Type it again');
  await pad(page, '1357');
  await expect(page.locator('#toast')).toHaveText('Lock is on', { timeout: 10000 });
  await expect(page.locator('#lock-screen')).toBeHidden();
  await expect(page.locator('#lk-sw')).toBeChecked();
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), LOCK_KEY)) || 'null');
  expect(saved).toMatchObject({ on: true, iter: 150000, fails: 0, level: 0, lockUntil: 0 });
  expect(saved.hash).not.toContain('1357');
  // never in the settings that sync
  expect(await page.evaluate(() => localStorage.getItem('daily_log_settings_v1') || '')).not.toContain(saved.hash);
  await page.locator('#lock-modal [data-lk="done"]').click();
  // the Lock row closed the Settings page (old openModal ~10837), so open it again to read the row
  await page.locator('.tab[data-tab="settings"]').click();
  await expect(page.locator('#set-lock-val')).toHaveText('On');

  await page.reload();
  await expect(page.locator('#lock-screen')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#lk-title')).toHaveText('Enter your PIN');
  await expect(page.locator('#root')).toHaveAttribute('inert', '');
  await pad(page, '0000');
  await expect(page.locator('#lk-msg')).toHaveText('Wrong PIN. 4 tries left before a wait.', { timeout: 10000 });
  await expect(page.locator('#lock-screen')).toBeVisible();
  // number keys on the keyboard work too
  await page.keyboard.type('1357');
  await expect(page.locator('#lock-screen')).toBeHidden({ timeout: 10000 });
  await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  await expect(page.locator('#tabbar')).toBeVisible();
});

test('five wrong PINs start a 30 s wait that a reload keeps', async ({ page }) => {
  await start(page, { [LOCK_KEY]: lockValue() });
  await expect(page.locator('#lock-screen')).toBeVisible({ timeout: 15000 });
  for (let i = 0; i < 5; i++) {
    await pad(page, '9999');
    await expect(page.locator('#lk-dots i.on')).toHaveCount(0, { timeout: 10000 });
  }
  await expect(page.locator('#lk-msg')).toHaveText('Too many tries. Try again in 0:30', { timeout: 10000 });
  await expect(page.locator('#lk-pad')).toHaveClass(/\blk-wait\b/);
  await page.reload();
  await expect(page.locator('#lk-msg')).toHaveText('Too many tries. Try again in 0:30', { timeout: 15000 });
});

test('change the PIN (needs the old one), then turn the lock off', async ({ page }) => {
  await start(page, { [LOCK_KEY]: lockValue() });
  await expect(page.locator('#lock-screen')).toBeVisible({ timeout: 15000 });
  await pad(page, PIN);
  await expect(page.locator('#lock-screen')).toBeHidden({ timeout: 10000 });
  await lockSheet(page);
  await page.locator('#lock-body [data-lk="change"]').click();
  await expect(page.locator('#lk-title')).toHaveText('Enter your current PIN');
  await pad(page, PIN);
  await expect(page.locator('#lk-title')).toHaveText('Choose a new PIN', { timeout: 10000 });
  await pad(page, '8642');
  await expect(page.locator('#lk-title')).toHaveText('Type the new PIN again');
  await pad(page, '8642');
  await expect(page.locator('#toast')).toHaveText('PIN changed', { timeout: 10000 });
  await page.locator('#lk-sw').locator('xpath=ancestor::label[1]').click();
  await expect(page.locator('#lk-title')).toHaveText('Enter your PIN to turn the lock off');
  await pad(page, '8642');
  await expect(page.locator('#toast')).toHaveText('Lock is off', { timeout: 10000 });
  await expect(page.locator('#lk-sw')).not.toBeChecked();
  expect(await page.evaluate((k) => localStorage.getItem(k), LOCK_KEY)).toBeNull();
});

test('Forgot PIN shows the confirm card; offline it keeps the lock', async ({ page }) => {
  await start(page, { [LOCK_KEY]: lockValue() });
  await expect(page.locator('#lock-screen')).toBeVisible({ timeout: 15000 });
  await page.locator('#lk-forgot').click();
  await expect(page.locator('#lk-confirm')).toBeVisible();
  await expect(page.locator('#lk-box')).toBeHidden();
  await page.context().setOffline(true);
  await page.locator('#lk-fg-go').click();
  await expect(page.locator('#lk-fg-msg')).toHaveText('Connect to the internet first so nothing is lost.');
  expect(await page.evaluate((k) => localStorage.getItem(k), LOCK_KEY)).not.toBeNull();
  await page.locator('#lk-fg-no').click();
  await expect(page.locator('#lk-box')).toBeVisible();
});
