import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { FIXED_NOW } from './parity';
import { seed } from './seed-todos-history';

// History flows on the new app: calendar, open a day, search, best/worst, weekly summary sheet.
async function history(page: Page) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, seed());
  await page.locator('#tabbar .tab[data-tab="history"]').click();
  await expect(page.locator('#history-screen #p5-cal')).toBeVisible({ timeout: 15000 });
}

test('calendar: select a day, see its entries, open it on Home', async ({ page }) => {
  await history(page);
  await expect(page.locator('#p5-cal .hist-cal-head h2')).toHaveText('December 2026');
  await expect(page.locator('#p5-cal [data-nav="1"]')).toBeDisabled();
  await page.locator('#p5-cal [data-k="2026-12-10"]').click();
  await expect(page.locator('#p5-day .ds-h3')).toHaveText('Thursday 10 Dec 2026');
  await expect(page.locator('#p5-day .ds-btn--primary')).toHaveText('Open day');
  await page.locator('#p5-day .ds-btn--primary').click();
  await expect(page.locator('#history-screen')).toHaveCount(0);
  await expect(page.locator('.tab[data-tab="home"]')).toHaveClass(/\bon\b/);
});

test('calendar: an old day is view only', async ({ page }) => {
  await history(page);
  await page.locator('#p5-cal [data-nav="-1"]').click();
  await expect(page.locator('#p5-cal .hist-cal-head h2')).toHaveText('November 2026');
  await page.locator('#p5-cal [data-k="2026-11-02"]').click();
  await expect(page.locator('#p5-day')).toContainText('Older than 30 days: view only.');
  await expect(page.locator('#p5-day .ds-btn--primary')).toHaveText('View day');
});

test('search finds entries newest first and clears', async ({ page }) => {
  await history(page);
  await expect(page.locator('#p5-count')).toHaveText('Type a word, or pick a category or dates.');
  await page.locator('#p5-q').fill('banana');
  await expect(page.locator('#p5-count')).toHaveText(/\d+ results/);
  const first = page.locator('#p5-results .hist-row').first();
  await expect(first).toHaveAttribute('data-open', '2026-12-08');
  await page.locator('#p5-clear').click();
  await expect(page.locator('#p5-results .hist-row')).toHaveCount(0);
  await expect(page.locator('#p5-q')).toHaveValue('');
});

test('best and worst day and the weekly summary sheet', async ({ page }) => {
  await history(page);
  await expect(page.locator('#p5-bwcard .hist-bw-row.best')).toBeVisible();
  await expect(page.locator('#p5-bwcard .hist-bw-row.worst')).toBeVisible();
  await page.getByRole('button', { name: 'This month', exact: true }).click();
  await expect(page.getByRole('button', { name: 'This month', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#wk-hist [data-wk="open"]').click();
  await expect(page.locator('#wk-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#wk-modal .wks-head h3')).toHaveText('Your week');
  await page.locator('#wk-modal').getByText('Last week', { exact: true }).click();
  await expect(page.locator('#wk-modal .wks-range')).toHaveText('Mon 30 Nov to Sun 6 Dec');
  await page.locator('#wk-modal [data-wk="close"]').click();
  await expect(page.locator('#wk-modal')).not.toHaveClass(/\bopen\b/);
});

test('the All days list opens a day', async ({ page }) => {
  await history(page);
  await expect(page.locator('#history-list .hist-day-row').first()).toHaveAttribute('data-date', '2026-12-12');
  await expect(page.locator('#history-list .hist-day-row').first().locator('.hist-day-main b')).toHaveText(
    'Saturday (today)',
  );
  await page.locator('#history-list .hist-day-row[data-date="2026-12-11"]').click();
  await expect(page.locator('.tab[data-tab="home"]')).toHaveClass(/\bon\b/);
});

test('header is the kit page header: no scene, forest or sky on History', async ({ page }) => {
  await history(page);
  await expect(page.locator('#history-screen .ds-header h1')).toHaveText('History');
  await expect(page.locator('#history-screen .sky, #history-screen .forest, #history-screen .sky-fx')).toHaveCount(0);
});

test('today is picked on first open and its entries are listed', async ({ page }) => {
  await history(page);
  await expect(page.locator('#p5-cal [data-k="2026-12-12"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#p5-day .ds-h3')).toHaveText('Saturday 12 Dec 2026');
  await expect(page.locator('#p5-day .hist-list button')).toHaveCount(2);
});

test('All days shows 30 days, Show more adds 30 more and then goes away', async ({ page }) => {
  await history(page);
  await expect(page.locator('#history-list .hist-day-row')).toHaveCount(26); // 30 days, minus the 4 quiet days of the seed
  await expect(page.locator('#history-list .hist-day-row').last()).toHaveAttribute('data-date', '2026-11-13');
  await page.locator('#p5-more').click();
  await expect(page.locator('#history-list .hist-day-row')).toHaveCount(42);
  await expect(page.locator('#p5-more')).toHaveCount(0);
});
