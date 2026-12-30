import { expect, test, type Page } from '@playwright/test';
import { FIXED_NOW } from './parity';
import { openSignedIn, notMember } from './helpers';
import { seed, seedData, seedSettings, TODAY } from './seed-todos-history';

// Functional checks of the NEW today page (Home view), at the fixed parity clock (Sat 12 Dec 2026, 10:18).
async function open(page: Page, s: ReturnType<typeof seed>) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, s);
  await expect(page.locator('#hx .hx-hero')).toBeVisible({ timeout: 15000 });
}

test("home shows the greeting, what is next and today's to-dos (late one first)", async ({ page }) => {
  await open(page, seed());
  await expect(page.locator('#header-date')).toHaveText('Saturday');
  await expect(page.locator('#hx .hx-hi')).toHaveText('Good morning');
  await expect(page.locator('#hx-next .hx-what')).toHaveText('Buy bananas');
  await expect(page.locator('#hx-next .hx-when')).toHaveText('6:30 pm, in 8 h 12 min');
  await expect(page.locator('#hx-next .ds-btn--primary')).toHaveText('Mark done');
  const rows = page.locator('#hx-todos .ds-swipe');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toHaveClass(/is-late/);
  await expect(rows.nth(0)).toContainText('Call the bank');
  await expect(rows.nth(0)).toContainText('Overdue, from an earlier day');
  await expect(page.locator('#hx-todos')).toContainText('Stretch for 10 minutes');
  await expect(rows.nth(3)).toHaveClass(/is-done/);
  // the tick on the late one ticks it off; the row stays, now done
  await page.locator('#hx-todos .ds-swipe[data-id="td2"] .ds-tick').click();
  await expect(page.locator('#hx-todos .ds-swipe[data-id="td2"]')).toHaveClass(/is-done/);
  await expect(page.locator('#hx-todos .ds-swipe[data-id="td2"]')).not.toHaveClass(/is-late/, { timeout: 3000 });
});

test('the day cards, Talk to AI / Add and the strips are off Home today, the + sheet has them', async ({ page }) => {
  await open(page, seed());
  for (const s of [
    '#morning',
    '#cards-container',
    '#main-screen .actions',
    '#todo-today',
    '#todo-strip',
    '#plan-strip',
    '#sn-strip',
    '#fr-strip',
  ])
    await expect(page.locator(s)).toBeHidden();
  await expect(page.locator('#today-bottom-bar')).toBeHidden(); // copy buttons are off by default
  await page.locator('#tabbar .tab-add').click();
  await expect(page.locator('#qa-modal')).toHaveClass(/\bopen\b/);
  // the + sheet is for logging; Plans, Snippets and Forest live in More
  for (const t of ['entry', 'todo', 'reminder', 'checkin', 'caffeine'])
    await expect(page.locator(`.qa-t[data-qa="${t}"]`)).toBeVisible();
  for (const t of ['plans', 'snippets', 'forest']) await expect(page.locator(`.qa-t[data-qa="${t}"]`)).toHaveCount(0);
});

test('an empty day: next up is the first glass and Drank it logs it', async ({ page }) => {
  const d = seedData();
  delete d[TODAY];
  await open(page, { data: d, settings: seedSettings({ todos: [], todoDaily: [] }) });
  await expect(page.locator('#hx-next .hx-what')).toHaveText(/^Drink \d+ ml$/);
  await expect(page.locator('#hx-next .ds-row-sub')).toHaveText('Your first glass of the day');
  await page.locator('#hx-next [data-hx="log"]').click();
  await expect(page.locator('#toast')).toHaveText(/^Added \d+ ml/);
  await expect(page.locator('#hx-next .ds-row-sub')).not.toHaveText('Your first glass of the day');
});

test('a shell opens a past day; Today goes back', async ({ page }) => {
  await open(page, seed());
  await page.locator('#hx-week .ds-day[data-key="2026-12-10"]').click();
  await page.locator('.hist-card-act[data-open]').click();
  await expect(page.locator('#header-label')).toContainText('Past day');
  await expect(page.locator('body')).toHaveClass(/hx-past/);
  await expect(page.locator('#copy-viewed-day-btn')).toBeVisible();
  await page.locator('#back-to-today-btn').click();
  await expect(page.locator('#header-label')).not.toContainText('Past day');
});

test("the friends row is one line with this week's points, and opens the board to join", async ({ page }) => {
  await open(page, seed());
  await notMember(page);
  await expect(page.locator('#hx-friends .hf-line')).toHaveText(/^\d+ points this week$/);
  const box = (await page.locator('#hx-friends').boundingBox())!;
  expect(box.height).toBeLessThan(80);
  await page.locator('#hx-friends').click();
  await expect(page.locator('#lb-body h3')).toHaveText('Compete with friends');
});

test('a past day still shows the day cards and the strips', async ({ page }) => {
  await open(page, seed());
  await page.locator('#hx-week .ds-day[data-key="2026-12-10"]').click();
  await page.locator('.hist-card-act[data-open]').click();
  await expect(page.locator('#cards-container .entry-item').first()).toBeVisible();
  await expect(page.locator('#hx-friends')).toBeHidden();
});
