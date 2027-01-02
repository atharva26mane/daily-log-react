// Check H of the loop (docs/loop/LOOP.md): bad days on Home. Nothing typed is lost when Home is left, the app
// reloads or closes mid-line, and water logged with no internet stays.
import { expect, test, type Page } from '@playwright/test';
import { watchErrors } from './check';
import { openWorld, SEEDS } from './seed';

const TODAY = '2026-12-24';
async function open(page: Page, world: 'forest' | 'ocean' = 'forest') {
  await openWorld(page, world, 'normal', {
    daily_log_settings_v1: JSON.stringify({ ...SEEDS.normal.settings, onboarded: 'existing' }),
    dl_wp2_ci_skip: TODAY,
    daily_log_morning_v1: TODAY,
  });
  await expect(page.locator('#wd-say')).toBeAttached({ timeout: 20_000 });
}
const tab = (page: Page, t: string) => page.locator(`#tabbar [data-tab="${t}"]`).click();
const say = (page: Page) => page.locator('#wd-say');

for (const world of ['forest', 'ocean'] as const)
  test(`${world}: a half-typed line on Home survives leaving Home and a reload, and goes once sent`, async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await open(page, world);
    await say(page).evaluate((n) => n.scrollIntoView({ block: 'center' }));
    await say(page).fill('two rotis and dal at');
    await tab(page, 'history');
    await tab(page, 'home');
    await expect(say(page)).toHaveValue('two rotis and dal at');
    await page.reload();
    await expect(say(page)).toHaveValue('two rotis and dal at', { timeout: 20_000 });
    await say(page).evaluate((n) => n.scrollIntoView({ block: 'center' }));
    await say(page).press('Enter');
    await page.evaluate(() => (window as unknown as { __dl: Record<string, (n: string) => void> }).__dl.close('ai'));
    await expect(say(page)).toHaveValue('');
    await page.reload();
    await expect(say(page)).toHaveValue('', { timeout: 20_000 });
    expect(errors).toEqual([]);
  });

test('forest: water logged with no internet shows at once and is still there after a reload', async ({
  page,
  context,
}) => {
  await open(page);
  await context.setOffline(true);
  await page.locator('[data-add="250"]').first().click();
  await expect(page.locator('#wd-ml')).toHaveText('1,500');
  await page.reload().catch(() => {});
  await context.setOffline(false);
  await page.reload();
  await expect(page.locator('#wd-ml')).toHaveText('1,500', { timeout: 20_000 });
});
