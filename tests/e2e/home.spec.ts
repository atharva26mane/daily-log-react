import { expect, test, type Page } from '@playwright/test';
import { FIXED_NOW } from './parity';
import { openSignedIn } from './helpers';
import { seed, seedData, seedSettings, TODAY } from './seed-todos-history';

// Functional checks of the NEW today page (Home view), at the fixed parity clock (Sat 12 Dec 2026, 10:18).
async function open(page: Page, s: ReturnType<typeof seed>) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, s);
  await expect(page.locator('#hx .hx-hero')).toBeVisible({ timeout: 15000 });
}

test('home shows the greeting, the late to-do and what is next', async ({ page }) => {
  await open(page, seed());
  await expect(page.locator('#header-date')).toHaveText('Saturday');
  await expect(page.locator('#hx .hx-hi')).toHaveText('good morning.');
  await expect(page.locator('#hx .hx-urg .hx-t')).toContainText('Call the bank');
  await expect(page.locator('#hx .hx-next .hx-what')).toHaveText('Buy bananas');
  await expect(page.locator('#hx .hx-later')).toContainText('Stretch for 10 minutes');
  // Done on the late one ticks it off
  await page.locator('#hx .hx-urg [data-hx="done"]').click();
  await expect(page.locator('#hx .hx-urg')).toHaveCount(0, { timeout: 3000 });
});

test('the day cards list today and a row opens for editing', async ({ page }) => {
  await open(page, seed());
  await expect(page.locator('#cards-container .card-total')).toHaveText('500 ml');
  await expect(page.locator('#cards-container .entry-item')).toHaveCount(2);
  await expect(page.locator('#cards-container .chip-add').first()).toBeVisible();
});

test('an empty day logs 250 ml from the empty card', async ({ page }) => {
  const d = seedData();
  delete d[TODAY];
  await open(page, { data: d, settings: seedSettings() });
  await expect(page.locator('#cards-container .empty-state')).toContainText('A fresh day.');
  await page.locator('[data-empty="water"]').click();
  await expect(page.locator('#toast')).toHaveText('Added 250 ml');
  await expect(page.locator('#cards-container .card-total')).toHaveText('250 ml');
});

test('a shell opens a past day; Today goes back', async ({ page }) => {
  await open(page, seed());
  await page.locator('.tab[data-tab="water"]').click();
  await page.locator('#shells .shell[data-date="2026-12-10"]').click();
  await expect(page.locator('#header-label')).toContainText('Past day');
  await expect(page.locator('body')).toHaveClass(/hx-past/);
  await expect(page.locator('#copy-viewed-day-btn')).toBeVisible();
  await page.locator('#back-to-today-btn').click();
  await expect(page.locator('#header-label')).not.toContainText('Past day');
});

test('the friends card asks to join when not on the board', async ({ page }) => {
  await open(page, seed());
  await expect(page.locator('#hx-friends .hf-go')).toHaveText('Join');
  await expect(page.locator('#hx-friends .hf-empty')).toContainText('Join the leaderboard');
});

test('strips: plans and forest are on Home', async ({ page }) => {
  await open(page, seed());
  await expect(page.locator('#plan-strip .ps-main b')).toHaveText('Plans');
  await expect(page.locator('#fr-strip .fr-mini-t')).toHaveCount(7);
});
