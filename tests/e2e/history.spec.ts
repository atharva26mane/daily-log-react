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
  await expect(page.locator('#p5-cal .p5-cal-head b')).toHaveText('December 2026');
  await expect(page.locator('#p5-cal [data-nav="1"]')).toBeDisabled();
  await page.locator('#p5-cal [data-k="2026-12-10"]').click();
  await expect(page.locator('#p5-day .p5-day-h b')).toHaveText('Thursday 10 Dec 2026');
  await expect(page.locator('#p5-day .p5-btn')).toHaveText('Open day');
  await page.locator('#p5-day .p5-btn').click();
  await expect(page.locator('#history-screen')).toHaveCount(0);
  await expect(page.locator('.tab[data-tab="home"]')).toHaveClass(/\bon\b/);
});

test('calendar: an old day is view only', async ({ page }) => {
  await history(page);
  await page.locator('#p5-cal [data-nav="-1"]').click();
  await expect(page.locator('#p5-cal .p5-cal-head b')).toHaveText('November 2026');
  await page.locator('#p5-cal [data-k="2026-11-02"]').click();
  await expect(page.locator('#p5-day')).toContainText('Older than 30 days: view only.');
  await expect(page.locator('#p5-day .p5-btn')).toHaveText('View day');
});

test('search finds entries newest first and clears', async ({ page }) => {
  await history(page);
  await expect(page.locator('#p5-count')).toHaveText('Type a word, or pick a category or dates.');
  await page.locator('#p5-q').fill('banana');
  await expect(page.locator('#p5-count')).toHaveText(/\d+ results/);
  const first = page.locator('#p5-results .p5-res').first();
  await expect(first).toHaveAttribute('data-open', '2026-12-08');
  await page.locator('#p5-clear').click();
  await expect(page.locator('#p5-results .p5-res')).toHaveCount(0);
  await expect(page.locator('#p5-q')).toHaveValue('');
});

test('best and worst day and the weekly summary sheet', async ({ page }) => {
  await history(page);
  await expect(page.locator('#p5-bwcard .p5-bw.best')).toBeVisible();
  await expect(page.locator('#p5-bwcard .p5-bw.worst')).toBeVisible();
  await page.locator('#p5-bwcard [data-kind="month"]').click();
  await expect(page.locator('#p5-bwcard [data-kind="month"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#wk-hist [data-wk="open"]').click();
  await expect(page.locator('#wk-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#wk-modal .wk-h h3')).toHaveText('Your week');
  await page.locator('#wk-modal [data-wk="off1"]').click();
  await expect(page.locator('#wk-modal .wk-h span')).toHaveText('Mon 30 Nov to Sun 6 Dec');
  await page.locator('#wk-modal [data-wk="close"]').click();
  await expect(page.locator('#wk-modal')).not.toHaveClass(/\bopen\b/);
});

test('the All days list opens a day', async ({ page }) => {
  await history(page);
  await expect(page.locator('#history-list .history-item').first()).toHaveAttribute('data-date', '2026-12-12');
  await expect(page.locator('#history-list .history-item').first().locator('.h-day')).toHaveText('Saturday (today)');
  await page.locator('#history-list .history-item[data-date="2026-12-11"]').click();
  await expect(page.locator('.tab[data-tab="home"]')).toHaveClass(/\bon\b/);
});

test('header forest: layers, leaves, fireflies, parallax on scroll and sway on tap', async ({ page }) => {
  await history(page);
  const forest = page.locator('#history-screen .sky > .forest');
  await expect(page.locator('#history-screen .sky > .sky-fx')).toHaveCount(1);
  await expect(forest.locator('> .f-layer')).toHaveCount(4);
  await expect(forest.locator('.forest-fx .leaf')).toHaveCount(7);
  await expect(forest.locator('.forest-fx .fly')).toHaveCount(9);
  await page.evaluate('window.scrollTo(0, 100)');
  await expect(forest.locator('> .f-layer').first()).toHaveAttribute('style', /translateY\(42(\.0)?px\)/);
  await page.evaluate('window.scrollTo(0, 0)');
  await forest.click({ position: { x: 40, y: 150 } });
  await expect(forest).toHaveClass(/\bsway\b/);
});
