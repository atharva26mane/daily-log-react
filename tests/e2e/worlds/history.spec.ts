// History in the living worlds, by real taps: calendar objects, the picked day's line, edit, delete and undo, live
// changes, sheets, the past-day page and its way back, the 4 AM day change, empty and very full days.
import { expect, test, type Page } from '@playwright/test';
import { entry, NOW, openWorld, SEEDS, WORLDS } from './seed';

const cell = (page: Page, k: string) => page.locator(`#p5-cal [data-k="${k}"]`);
const rows = (page: Page) => page.locator('#p5-day .hist-row');
async function toHistory(page: Page) {
  await page.locator('#tabbar [data-tab="history"]').click();
  await expect(page.locator('#p5-cal')).toBeVisible();
}
async function seedData(page: Page, data: unknown, at = NOW, world: (typeof WORLDS)[number] = 'forest') {
  await openWorld(page, world, 'normal', { daily_log_data_v1: JSON.stringify(data) }, at);
  await toHistory(page);
}

for (const world of WORLDS)
  test(`${world}: each day shows its own object, nothing runs outside at 360`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await openWorld(page, world);
    await toHistory(page);
    await expect(page.locator('.wband[data-screen="history"] h1')).toHaveText('History');
    for (const [k, s] of [
      ['2026-12-20', 'before'],
      ['2026-12-21', 'reached'],
      ['2026-12-22', 'partly'],
      ['2026-12-24', 'partly'],
      ['2026-12-25', 'future'],
    ])
      await expect(cell(page, k)).toHaveAttribute('data-state', s);
    await expect(cell(page, '2026-12-21').locator('.dayobj img')).toBeVisible();
    const card = (await page.locator('#p5-cal').boundingBox())!;
    const sun = (await cell(page, '2026-12-20').boundingBox())!;
    expect(sun.x + sun.width).toBeLessThanOrEqual(card.x + card.width);
    expect(sun.width).toBeGreaterThanOrEqual(44);
    expect(sun.height).toBeGreaterThanOrEqual(44);
    await expect(page.locator('#p5-day .hist-thread')).toHaveCount(1);
  });

test('edit, delete and undo from the picked day change the calendar at once', async ({ page }) => {
  await openWorld(page, 'forest');
  await toHistory(page);
  await cell(page, '2026-12-22').click();
  await expect(page.locator('#p5-day h3')).toContainText('Tuesday 22 Dec');
  await rows(page).first().click();
  const text = page.locator('#entry-text-input');
  await expect(text).toBeVisible();
  await text.fill('2700 ml');
  await page.locator('#save-entry-btn').click();
  await expect(page.locator('#p5-day .hist-tx')).toHaveText('2700 ml');
  await expect(cell(page, '2026-12-22')).toHaveAttribute('data-state', 'reached');
  await page.locator('#p5-day .hist-del').click();
  await expect(rows(page)).toHaveCount(0);
  await expect(cell(page, '2026-12-22')).toHaveAttribute('data-state', 'nothing');
  await page.locator('.ds-toast', { hasText: 'Entry deleted' }).getByRole('button', { name: 'Undo' }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(cell(page, '2026-12-22')).toHaveAttribute('data-state', 'reached');
});

test('a change saved in another tab shows without a reload', async ({ page, context }) => {
  await openWorld(page, 'ocean');
  await toHistory(page);
  const data = { ...SEEDS.normal.data, '2026-12-23': [], '2026-12-24': [entry('z1', '09:00', 'water', '2600 ml')] };
  const other = await context.newPage();
  await other.route('**/other.html', (r) => r.fulfill({ contentType: 'text/html', body: '<p>other</p>' }));
  await other.goto('/other.html');
  await other.evaluate((d) => localStorage.setItem('daily_log_data_v1', d), JSON.stringify(data));
  await expect(cell(page, '2026-12-24')).toHaveAttribute('data-state', 'reached');
  await expect(cell(page, '2026-12-23')).toHaveAttribute('data-state', 'nothing');
  await expect(rows(page)).toHaveCount(1);
});

test('the past-day page has a clear way back to the same day in History', async ({ page }) => {
  await openWorld(page, 'monsoon');
  await toHistory(page);
  await cell(page, '2026-12-22').click();
  await page.getByRole('button', { name: 'Open day' }).click();
  await expect(page.locator('#header-date')).toHaveText('Tuesday');
  await expect(page.locator('#header-label')).toHaveText('Past day, 22 Dec 2026');
  await expect(page.locator('#cards-container .entry-item')).toHaveCount(1);
  await page.locator('#back-to-history-btn').click();
  await expect(cell(page, '2026-12-22')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Open day' }).click();
  await page.locator('#back-to-today-btn').click();
  await expect(page.locator('#world')).toBeVisible();
});

test('search, best and worst, all days', async ({ page }) => {
  await openWorld(page, 'himalaya', 'normal', {
    daily_log_settings_v1: JSON.stringify({ ...SEEDS.normal.settings, catHidden: ['gudlax'] }),
  });
  await toHistory(page);
  await page.locator('#hist-open-search').click();
  await expect(page.locator('#p5-cat')).not.toContainText('Gudlax');
  await page.locator('#p5-q').fill('poha');
  await expect(page.locator('#p5-results .hist-row')).toHaveCount(1);
  await page.locator('#hist-search-sheet').getByRole('button', { name: 'Close' }).click();
  await page.locator('#hist-open-bw').click();
  await expect(page.locator('#hist-bw-sheet .hist-bw-row.best')).toContainText('Monday 21 Dec');
  await page.locator('#hist-bw-sheet').getByRole('button', { name: 'Close' }).click();
  await page.locator('#hist-all-btn').click();
  await expect(page.locator('#history-list .hist-day-row')).toHaveCount(4);
  await page.locator('#history-list [data-date="2026-12-23"]').click();
  await expect(page.locator('#header-date')).toHaveText('Wednesday');
});

test('Insights shows the same objects, opens a day and the weekly summary', async ({ page }) => {
  await openWorld(page, 'volcano');
  await page.locator('#tabbar [data-tab="more"]').click();
  await page.locator('#more-insights').click();
  await expect(page.locator('#ins-heat [data-date="2026-12-21"] .dayobj')).toHaveAttribute('data-s', 'reached');
  await page.locator('#ins-see-week').click();
  await expect(page.locator('#wk-modal h2')).toHaveText('Weekly summary');
  await page.locator('#wk-modal [data-wk="close"]').click();
  await page.locator('#more-insights').click();
  await page.locator('#ins-heat [data-date="2026-12-21"]').click();
  await expect(page.locator('#header-date')).toHaveText('Monday');
});

test('no history at all: no day is shown as missed', async ({ page }) => {
  await openWorld(page, 'forest', 'empty');
  await toHistory(page);
  await expect(page.locator('#p5-cal [data-state="nothing"]')).toHaveCount(1);
  await expect(page.locator('#p5-day')).toContainText('Nothing logged yet today');
  await expect(page.locator('#p5-cal [data-nav="-1"]')).toBeDisabled();
  await page.locator('#hist-all-btn').click();
  await expect(page.locator('#hist-all-sheet')).toContainText('No saved days yet');
});

test('40 entries with very long texts, and a day older than the edit limit', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const list = Array.from({ length: 40 }, (_, i) =>
    entry(
      'x' + i,
      String(5 + Math.floor(i / 3)).padStart(2, '0') + ':' + (i % 3) + '5',
      'notes',
      'longword'.repeat(20),
    ),
  );
  await seedData(page, {
    '2026-12-24': list,
    '2026-10-05': [entry('o', '10:00', 'food', 'Dal rice', '2026-10-05')],
  });
  await expect(rows(page)).toHaveCount(40);
  const line = (await page.locator('.hist-thread').boundingBox())!;
  const all = (await page.locator('#p5-line').boundingBox())!;
  expect(line.height).toBeGreaterThanOrEqual(all.height);
  expect(await page.evaluate('document.documentElement.scrollWidth - innerWidth')).toBe(0);
  await page.locator('#p5-cal [data-nav="-1"]').click();
  await page.locator('#p5-cal [data-nav="-1"]').click();
  await cell(page, '2026-10-05').click();
  await expect(page.locator('#p5-day')).toContainText('view only');
  await expect(page.locator('#p5-day .hist-del')).toHaveCount(0);
  await page.getByRole('button', { name: 'View day' }).click();
  await expect(page.locator('#cards-container')).toContainText('View only');
});

test('the 4 AM day change on a month end moves today and the month on', async ({ page }) => {
  await seedData(
    page,
    { '2026-12-31': [entry('n', '10:00', 'water', '2600 ml', '2026-12-31')] },
    '2027-01-01T03:58:00+05:30',
  );
  await expect(page.locator('#p5-cal h2')).toHaveText('December 2026');
  await expect(cell(page, '2026-12-31')).toHaveAttribute('aria-pressed', 'true');
  await page.clock.runFor(4 * 60_000);
  await expect(page.locator('#p5-cal h2')).toHaveText('January 2027');
  await expect(cell(page, '2027-01-01')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#p5-day h3')).toContainText('1 Jan 2027');
});
