// Check B of the loop (docs/loop/LOOP.md): water logged, undone or deleted on one screen shows on every other screen
// that shows it, at once, with no reload: Home, the Water page, History's day panel and Insights' 7-day chart.
import { expect, test, type Page } from '@playwright/test';
import { watchErrors } from './check';
import { openWorld, SEEDS } from './seed';

const TODAY = '2026-12-24';
interface Win {
  __dl: Record<string, (...a: unknown[]) => unknown>;
}

async function open(page: Page, world: 'forest' | 'monsoon') {
  await openWorld(page, world, 'normal', {
    daily_log_settings_v1: JSON.stringify({ ...SEEDS.normal.settings, onboarded: 'existing' }),
    dl_wp2_ci_skip: TODAY,
    daily_log_morning_v1: TODAY,
  });
  await expect(page.locator('#wd-ml')).toBeVisible({ timeout: 20_000 });
  await page.waitForFunction(() => !!(window as unknown as { __dl?: unknown }).__dl);
}
const tab = (page: Page, t: string) => page.locator(`#tabbar [data-tab="${t}"]`).click();
const homeMl = async (page: Page) => (await page.locator('#wd-ml').innerText()).trim();
/** The water total History shows for today, read from its day panel's words. */
async function historyToday(page: Page) {
  await tab(page, 'history');
  const day = page.locator('#p5-day');
  await expect(day).toBeVisible();
  return (await day.innerText()).replace(/\s+/g, ' ');
}
/** Today's bar in Insights (its label names the amount). */
async function insightsToday(page: Page) {
  await page.evaluate(() => (window as unknown as Win).__dl.open('insights'));
  const bar = page.locator(`#ins-chart [data-date="${TODAY}"]`);
  await expect(bar).toHaveCount(1);
  const label = (await bar.getAttribute('aria-label')) || '';
  await page.evaluate(() => (window as unknown as Win).__dl.close('insights'));
  return label;
}

for (const world of ['forest', 'monsoon'] as const)
  test(`${world}: water added on Home shows on Water, History and Insights at once, and Undo takes it back everywhere`, async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await open(page, world);
    expect(await homeMl(page)).toBe('1,250');
    const hist0 = await historyToday(page);
    expect(hist0).toMatch(/1,250|1250/);
    const ins0 = await insightsToday(page);
    expect(ins0).toMatch(/1,250|1250/);

    await tab(page, 'home');
    await page.locator('[data-add="500"]').first().click();
    await expect(page.locator('#wd-ml')).toHaveText('1,750');

    await tab(page, 'water');
    await expect(page.locator('#world-water #wd-ml, #world-water .ww-num').first()).toContainText('1,750');
    expect(await historyToday(page)).toMatch(/1,750|1750/);
    expect(await insightsToday(page)).toMatch(/1,750|1750/);

    await tab(page, 'home');
    await page.locator('#wd-undo').click();
    await expect(page.locator('#wd-ml')).toHaveText('1,250');
    expect(await historyToday(page)).toMatch(/1,250|1250/);
    expect(await insightsToday(page)).toMatch(/1,250|1250/);
    expect(errors).toEqual([]);
  });

test('forest: a water entry deleted in History leaves Home and Insights at once', async ({ page }) => {
  await open(page, 'forest');
  await tab(page, 'history');
  await expect(page.locator('#p5-day')).toBeVisible();
  // e4 is 750 ml at 11:30 in the seed
  await page.locator('#p5-day [data-id="e4"]').first().click();
  await page.locator('#delete-entry-btn').click();
  await expect(page.locator('#p5-day')).not.toContainText('750 ml');
  expect(await insightsToday(page)).toMatch(/500/);
  await tab(page, 'home');
  await expect(page.locator('#wd-ml')).toHaveText('500');
});
