import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openReminders, openSignedIn, openAdvanced, toSettings } from './helpers';
import { FIXED_NOW } from './parity';
import { seed, TODAY } from './seed-settings';

// Settings, Reminders and Check-in flows on the new app.
async function start(page: Page, extra: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, seed(extra));
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
}
async function settings(page: Page) {
  await toSettings(page);
  await expect(page.locator('#settings-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('body')).toHaveClass(/\bset-page\b/);
}

test('theme switch changes the body class and is kept after reload', async ({ page }) => {
  await start(page);
  await settings(page);
  await page.locator('#set-theme-row').click();
  await expect(page.locator('#theme-modal')).toHaveClass(/\bopen\b/);
  await page.locator('#theme-modal .r4-theme-opt[data-theme="volcano"]').click();
  await expect(page.locator('body')).toHaveClass(/\btheme-volcano\b/);
  await expect(page.locator('#theme-modal')).not.toHaveClass(/\bopen\b/);
  expect(await page.evaluate(() => localStorage.getItem('daily_log_theme_v1'))).toBe('volcano');
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/\btheme-volcano\b/);
  await settings(page);
  await page.locator('#set-theme-row').click();
  await page.locator('#theme-modal .r4-theme-opt[data-theme="himalaya"]').click();
  await expect(page.locator('body')).toHaveClass(/\btheme-himalaya\b/);
  await expect(page.locator('body')).not.toHaveClass(/\btheme-volcano\b/);
});

test('backup export downloads the old file name with the old shape', async ({ page }) => {
  await start(page);
  await settings(page);
  await page.locator('#set-backup-row').click();
  await expect(page.locator('#backup-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#storage-status')).toContainText('Storage protection');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#export-btn').click()]);
  expect(dl.suggestedFilename()).toBe('daily-log-backup-2026-12-12.json');
  const path = await dl.path();
  const text = path ? readFileSync(path, 'utf8') : '{}';
  const json = JSON.parse(text);
  // old exportJson shape: { version: 1, exportedAt, data: <daily_log_data_v1> }
  expect(json.version).toBe(1);
  expect(typeof json.exportedAt).toBe('string');
  expect(json.data[TODAY][0].text).toBe('water 250ml');
  await expect(page.locator('#toast')).toHaveText('Backup downloaded');
});

test('text size, vibration and sign-out confirm', async ({ page }) => {
  await start(page);
  await settings(page);
  await openAdvanced(page);
  await page.locator('#set-hap-row').click();
  expect(await page.evaluate(() => localStorage.getItem('daily_log_haptics_v1'))).not.toBeNull();
  await page.locator('#set-signout-row').click();
  await expect(page.locator('#so-val')).toHaveText('Tap again to confirm');
  // Settings is a page here, so its close button is hidden (old CSS); the user leaves by tapping Home.
  await page.locator('.tab[data-tab="home"]').click();
  await expect(page.locator('.tab[data-tab="home"]')).toHaveClass(/\bon\b/);
  await expect(page.locator('body')).not.toHaveClass(/\bset-page\b/);
  // Text size last: Large puts the old CSS `zoom: 1.12` on every child of the sheet, and Playwright's clicks
  // inside CSS zoom miss their target (the click never lands). So nothing is clicked on the page after it.
  await settings(page);
  await expect(page.locator('#set-ts-val')).toHaveText('Normal');
  await page.locator('#set-ts-row').click();
  await expect(page.locator('#set-ts-val')).toHaveText('Large');
  await expect(page.locator('body')).toHaveAttribute('data-ts', 'l');
  expect(await page.evaluate(() => localStorage.getItem('daily_log_ts_v1'))).toBe('l');
});

test('reminders: add, edit and delete an own reminder', async ({ page }) => {
  await start(page);
  await openReminders(page);
  await expect(page.locator('#rem-list .r4-rem')).toHaveCount(2);
  await page.locator('#rem-label').fill('Call mum');
  await page.locator('#rem-time').fill('19:00');
  await page.locator('#rem-days [data-d="0"]').click();
  await page.locator('#rem-days [data-d="6"]').click();
  await page.locator('#rem-add').click();
  await expect(page.locator('#toast')).toHaveText('Reminder added');
  const row = page.locator('#rem-list .r4-rem', { hasText: 'Call mum' });
  await expect(row.locator('small')).toContainText('Weekends');
  await row.click();
  await page.locator('#re-label').fill('Call mum and dad');
  await page.locator('[data-save]').click();
  await expect(page.locator('#toast')).toHaveText('Reminder saved');
  await page.locator('#rem-list .r4-rem', { hasText: 'Call mum and dad' }).click();
  await page.locator('[data-del]').click();
  await expect(page.locator('[data-del]')).toHaveText('Tap again');
  await page.locator('[data-del]').click();
  await expect(page.locator('#rem-list .r4-rem')).toHaveCount(2);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}'));
  expect(saved.reminders.custom.map((x: { id: string }) => x.id)).toEqual(['r1', 'r2']);
  await page.locator('#rem-close').click();
  await expect(page.locator('#rem-modal')).not.toHaveClass(/\bopen\b/);
});

test('check-in: a face moves on by itself, Later snoozes, the deck finishes', async ({ page }) => {
  await start(page);
  await page.locator('.tab[data-tab="add"]').click();
  await page.locator('.qa-t[data-qa="checkin"]').click();
  await expect(page.locator('#ck')).toHaveAttribute('data-slot', 'wake');
  await expect(page.locator('#ck .ck-count')).toHaveText('1 of 8');
  await page.locator('#ck .ck-face[data-v="0"]').click();
  await expect(page.locator('#ck .ck-count')).toHaveText('2 of 8');
  // swipe left = skip
  const card = page.locator('#ck .ck-card[data-card="recovery"] .ck-q');
  const box = await card.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2, { steps: 4 });
    await page.mouse.move(box.x + box.width / 2 - 160, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
  }
  await expect(page.locator('#ck .ck-count')).toHaveText('3 of 8');
  await page.locator('#ck .ck-later').click();
  await expect(page.locator('#ck')).toHaveCount(0);
  const z = await page.evaluate(() => JSON.parse(localStorage.getItem('dl_ck_snooze') || 'null'));
  expect(z).toMatchObject({ day: TODAY, slot: 'wake' });

  // Opened again, the deck starts over with no answers (old open(): S.a = {}), so answer the sleep card again
  await page.locator('.tab[data-tab="add"]').click();
  await page.locator('.qa-t[data-qa="checkin"]').click();
  await expect(page.locator('#ck .ck-count')).toHaveText('1 of 8');
  await page.locator('#ck .ck-face[data-v="0"]').click();
  await expect(page.locator('#ck .ck-count')).toHaveText('2 of 8');
  for (let k = 0; k < 6; k++) {
    await page.locator('#ck .ck-skip').click();
    await page.waitForTimeout(300);
  }
  await page.locator('#ck .ck-next').click();
  await expect(page.locator('#ck .ck-done h3')).toHaveText('You are set for today, Test');
  await page.locator('#ck .ck-done .ck-next').click();
  await expect(page.locator('#ck')).toHaveCount(0);
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}'));
  expect(s.checkins[TODAY].wake.sleep).toBe(0);
});

test.describe('shorter Settings', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('about 2 screens tall, no row twice, Advanced and the water plan times open on tap', async ({ page }) => {
    await start(page);
    await settings(page);
    await page.waitForTimeout(500);
    const screens = await page.evaluate(() => {
      const el = document.querySelector('#settings-modal .r4-scroll') as HTMLElement;
      return el.scrollHeight / 844;
    });
    // 2 screens, plus the Design switch (the way back to the new worlds) that this page got later
    expect(screens).toBeLessThanOrEqual(2.1);
    const ids = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#settings-modal [id^="set-"][id$="-row"]')).map((e) => e.id),
    );
    expect(new Set(ids).size).toBe(ids.length);
    await expect(page.locator('#settings-modal .ds-tile')).toHaveCount(0);
    for (const gone of ['#set-lb-row', '#set-share-row', '#set-invite-row'])
      await expect(page.locator(gone)).toHaveCount(0);
    await expect(page.locator('#set-tilt-row')).toHaveCount(0);
    await openAdvanced(page);
    for (const id of ['#set-tilt-row', '#set-snd-row', '#set-wx-row', '#set-mem-row', '#set-copy-sw', '#set-hap-row'])
      await expect(page.locator('#set-adv ' + id)).toHaveCount(1);
    await page.locator('#set-times-row').click();
    await expect(page.locator('#set-times #wp2-wake')).toBeVisible();
    await expect(page.locator('#set-times #wp2-sw')).toHaveCount(1);
  });
});
