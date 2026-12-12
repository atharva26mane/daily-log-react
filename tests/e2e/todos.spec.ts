import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { FIXED_NOW } from './parity';
import { seed } from './seed-todos-history';

// To-do flows on the new app: add, tick to "all done", move to every day, delete, Home swipe undo.
async function start(page: Page) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, seed());
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
}
const sheet = async (page: Page) => {
  await page.locator('#todo-strip').click();
  await expect(page.locator('#todo-modal')).toHaveClass(/\bopen\b/);
};

test('adds a to-do for today and shows it on the Home card', async ({ page }) => {
  await start(page);
  await sheet(page);
  await page.locator('#td-input').fill('Water the plants');
  await page.locator('#td-time').fill('17:45');
  await expect(page.locator('#td-time-label')).toHaveText('Alert at 5:45 pm');
  await page.locator('#td-input').press('Enter');
  await expect(page.locator('#td-list .td-row', { hasText: 'Water the plants' })).toBeVisible();
  await expect(page.locator('#td-input')).toHaveValue('');
  await page.locator('#td-close').click();
  await expect(page.locator('#todo-today .td-item', { hasText: 'Water the plants' })).toBeVisible();
});

test('ticking the last open to-do of today shows the all-done card and toast', async ({ page }) => {
  await start(page);
  for (const id of ['td2', 'td1', 'td3']) {
    await page.locator(`#todo-today [data-id="${id}"] .td-check`).click();
    await page.waitForTimeout(700);
  }
  await expect(page.locator('#toast')).toHaveText('All done for today. Nice work.');
  await expect(page.locator('#todo-today .td-title')).toHaveText('All done today');
  await expect(page.locator('#todo-today .td-alldone')).toContainText('Everything for today is done.');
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
  await expect(page.locator('#toast')).toHaveText('Deleted');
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
