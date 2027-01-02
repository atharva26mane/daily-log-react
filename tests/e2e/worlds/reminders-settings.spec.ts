// Check E of the loop (docs/loop/LOOP.md) on Reminders: every switch and choice shows its effect at once, stays
// after a reload, and changes back. Living worlds look, Forest.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { openReminders } from '../helpers';
import { watchErrors } from './check';
import { openWorld, SEEDS } from './seed';

const TODAY = '2026-12-24';
const REMINDERS = {
  water: { on: true, mode: 'smart' },
  custom: [{ id: 'r1', label: 'Take vitamins', time: '21:00', days: [], on: true }],
};

async function open(page: Page) {
  await openWorld(page, 'forest', 'normal', {
    daily_log_settings_v1: JSON.stringify({ ...SEEDS.normal.settings, onboarded: 'existing', reminders: REMINDERS }),
    dl_wp2_ci_skip: TODAY,
    daily_log_morning_v1: TODAY,
  });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 20_000 });
  await openReminders(page);
}
async function reload(page: Page) {
  await page.reload();
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 20_000 });
  await openReminders(page);
}
const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}').reminders);
/** A real tap lands on the switch's track (the input under it is only for screen readers). */
const tapSwitch = (sw: Locator) => sw.locator('xpath=..').click();
const reveal = (page: Page, css: string) => page.locator(css).evaluate((n) => n.scrollIntoView({ block: 'center' }));

test('a reminder switched off stays off after a reload, and on again after switching back', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const sw = page.getByRole('switch', { name: 'Turn on or off: Take vitamins' });
  await sw.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await expect(sw).toBeChecked();
  await tapSwitch(sw);
  await expect(sw).not.toBeChecked();
  expect((await saved(page)).custom[0].on).toBe(false);
  await reload(page);
  const sw2 = page.getByRole('switch', { name: 'Turn on or off: Take vitamins' });
  await expect(sw2).not.toBeChecked();
  await sw2.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await tapSwitch(sw2);
  await expect(sw2).toBeChecked();
  await reload(page);
  await expect(page.getByRole('switch', { name: 'Turn on or off: Take vitamins' })).toBeChecked();
  expect(errors).toEqual([]);
});

test('"Turn off vibrations for today" stays on after a reload, and off after switching back', async ({ page }) => {
  await open(page);
  await reveal(page, '#rem-quiet-row');
  await expect(page.locator('#rem-quiet')).not.toBeChecked();
  await page.locator('#rem-quiet-row').click();
  await expect(page.locator('#rem-quiet')).toBeChecked();
  await reload(page);
  await reveal(page, '#rem-quiet-row');
  await expect(page.locator('#rem-quiet')).toBeChecked();
  await page.locator('#rem-quiet-row').click();
  await expect(page.locator('#rem-quiet')).not.toBeChecked();
  await reload(page);
  await reveal(page, '#rem-quiet-row');
  await expect(page.locator('#rem-quiet')).not.toBeChecked();
});

test('water reminders: the switch and "How often" stay after a reload, and change back', async ({ page }) => {
  await open(page);
  const water = page.locator('#rem-water');
  test.skip(!(await water.count()) || !(await water.isVisible()), 'water reminders are run by the water plan here');
  await reveal(page, '#rem-mode');
  await page.locator('#rem-mode [data-m="120"]').click();
  await expect(page.locator('#rem-mode [data-m="120"]')).toHaveAttribute('aria-checked', 'true');
  expect((await saved(page)).water.mode).toBe('120');
  await reload(page);
  await reveal(page, '#rem-mode');
  await expect(page.locator('#rem-mode [data-m="120"]')).toHaveAttribute('aria-checked', 'true');
  await page.locator('#rem-mode [data-m="smart"]').click();
  await reveal(page, '#rem-water');
  await tapSwitch(page.locator('#rem-water'));
  await expect(page.locator('#rem-water')).not.toBeChecked();
  await reload(page);
  await reveal(page, '#rem-water');
  await expect(page.locator('#rem-water')).not.toBeChecked();
  expect(await saved(page)).toMatchObject({ water: { on: false, mode: 'smart' } });
});
