import { expect, test, type Page } from '@playwright/test';
import { openFromPlus, openSignedIn } from './helpers';
import { FIXED_NOW } from './parity';
import { seed } from './seed-todos-history';

// To-do flows on the new app: add, tick to "all done", move to every day, delete, Home swipe undo.
async function start(page: Page) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, seed());
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
}
// the to-do strip and card are off Home since the Home restyle (old app PR #15): the + sheet's To-do tile opens the sheet
const sheet = async (page: Page) => {
  await openFromPlus(page, 'todo');
  await expect(page.locator('#todo-modal')).toHaveClass(/\bopen\b/);
};

test("adds a to-do for today and shows it in Home's to-dos", async ({ page }) => {
  await start(page);
  await sheet(page);
  await page.locator('#td-input').fill('Water the plants');
  await page.locator('#td-time').fill('17:45');
  await expect(page.locator('#td-time-label')).toHaveText('Alert at 5:45 pm');
  await page.locator('#td-input').press('Enter');
  await expect(page.locator('#td-list .td-row', { hasText: 'Water the plants' })).toBeVisible();
  await expect(page.locator('#td-input')).toHaveValue('');
  await page.locator('#td-close').click();
  await expect(page.locator('#hx-todos .ds-swipe', { hasText: 'Water the plants' })).toBeVisible();
});

test("ticking the last open to-do of today in Home's to-dos shows the all-done toast and cheer", async ({ page }) => {
  await start(page);
  for (const id of ['td2', 'td1', 'td3']) {
    await page.locator(`#hx-todos .ds-swipe[data-id="${id}"] .td-check`).click();
    await page.waitForTimeout(750);
  }
  await expect(page.locator('#toast')).toHaveText('All done for today. Nice work.');
  await expect(page.locator('#hx-cheer')).toContainText('All done for today');
  // nothing open: the two latest done ones stay, ticked
  await expect(page.locator('#hx-todos .ds-swipe')).toHaveCount(2);
  await expect(page.locator('#hx-todos .ds-swipe:not(.is-done)')).toHaveCount(0);
});

test('Home to-do rows: swipe left deletes with Undo, Enter on a row edits it in the sheet', async ({ page }) => {
  await start(page);
  const ids = () =>
    page.evaluate(() =>
      (JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}').todos || []).map((t: { id: string }) => t.id),
    );
  const front = page.locator('#hx-todos .ds-swipe[data-id="td3"] .ds-swipe-front');
  // centred, so the press is not on the tab bar that sits over the bottom of the page
  await front.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  const b = (await front.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.7, b.y + b.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(b.x + b.width * 0.7 - i * 22, b.y + b.height / 2);
  await page.mouse.up();
  await expect.poll(ids).not.toContain('td3');
  await expect(page.locator('.ds-toast')).toContainText('To-do deleted');
  await page.locator('.ds-toast .ds-toast-act').click();
  await expect.poll(ids).toContain('td3');
  await expect(page.locator('#hx-todos .ds-swipe[data-id="td3"]')).toBeVisible();
  await page.locator('#hx-todos .ds-swipe[data-id="td1"] .ds-swipe-front').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#todo-modal')).toHaveClass(/\bopen\b/);
});

test('moves a to-do to every day and deletes another', async ({ page }) => {
  await start(page);
  await sheet(page);
  await page.locator('#td-list [data-id="td5"] .td-text').click();
  await page.locator('#td-list [data-id="td5"] [data-move="daily"]').click();
  await expect(page.locator('#toast')).toHaveText('This to-do now comes back every day');
  await expect(page.locator('#td-list [data-id="td5"] .td-tag.daily')).toBeVisible();
  await page.locator('#td-list [data-id="td6"] .td-text').click();
  await page.locator('#td-list [data-id="td6"] .td-del').click();
  await expect(page.locator('.ds-toast-msg').filter({ hasText: 'Deleted' })).toBeVisible();
  await expect(page.locator('#td-list [data-id="td6"]')).toHaveCount(0);
});

test('Show done lists done to-dos', async ({ page }) => {
  await start(page);
  await sheet(page);
  await expect(page.locator('#td-done-toggle')).toHaveText('Show done (2)');
  await page.locator('#td-done-toggle').click();
  await expect(page.locator('#td-done-toggle')).toHaveText('Hide done (2)');
  await expect(page.locator('#td-list .td-item.is-done')).toHaveCount(2);
});
