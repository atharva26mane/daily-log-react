// Pictures for the use-and-fix loop (docs/loop/LOOP.md): the screens the pass is looking at, in the worlds and modes
// it names. They go to test-results/parity/loop-*.png (CI keeps them on the parity-shots-<branch> branch) and are
// looked at by eye. The only checks here are that each screen opened without a page error.
import { expect, test, type Page } from '@playwright/test';
import { toSettings } from '../helpers';
import { watchErrors } from './check';
import { openWorld, SEEDS, type WORLDS } from './seed';

const DIR = 'test-results/parity';
type World = (typeof WORLDS)[number];
type Mode = 'light' | 'dark' | 'device';

async function open(page: Page, world: World, mode: Mode, at?: string) {
  await openWorld(
    page,
    world,
    'normal',
    {
      daily_log_settings_v1: JSON.stringify({ ...SEEDS.normal.settings, onboarded: 'existing' }),
      daily_log_ds_v1: JSON.stringify({ mode }),
      dl_wp2_ci_skip: '2026-12-24',
      daily_log_morning_v1: '2026-12-24',
    },
    at,
  );
}
const shot = (page: Page, name: string, full = false) =>
  page.screenshot({ path: `${DIR}/loop-${name}.png`, fullPage: full });

// pass 3: night (9 pm), dark mode
const NIGHT = '2026-12-24T21:00:00+05:30';
test.use({ reducedMotion: 'reduce' });
for (const world of ['volcano', 'himalaya', 'ocean'] as const) {
  test(`${world} dark at night: Home, Water and History`, async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, world, 'dark', NIGHT);
    // the pictures wait for Home itself (the first run caught "Opening your log" and the words still fading in)
    await expect(page.locator('#world .wd')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(2500);
    await shot(page, `${world}-dark-night-home`);
    await shot(page, `${world}-dark-night-home-full`, true);
    await page.locator('#tabbar [data-tab="water"]').click();
    await page.waitForTimeout(1200);
    await shot(page, `${world}-dark-night-water`);
    await page.locator('#tabbar [data-tab="history"]').click();
    await page.waitForTimeout(1200);
    await shot(page, `${world}-dark-night-history`);
    expect(errors).toEqual([]);
  });
}

for (const mode of ['light', 'dark', 'device'] as const) {
  test(`Settings > Appearance in ${mode}`, async ({ page }) => {
    if (mode === 'device') await page.emulateMedia({ colorScheme: 'dark' });
    const errors = watchErrors(page);
    await open(page, 'forest', mode);
    await toSettings(page);
    const row = page.locator('#set-appearance-row');
    await row.waitFor({ state: 'attached' });
    await row.evaluate((n) => n.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(600);
    await shot(page, `settings-appearance-${mode}`);
    expect(errors).toEqual([]);
  });
}

test('Settings > Appearance at 360 px wide: the Mode row stays one line', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await open(page, 'forest', 'light');
  await toSettings(page);
  const row = page.locator('#set-appearance-row');
  await row.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(600);
  await shot(page, 'settings-appearance-360');
  // one line: the switch sits beside the word, not under it, and nothing runs off the screen
  const box = (await row.boundingBox())!;
  const word = (await row.locator('#set-appearance-label').boundingBox())!;
  const seg = (await row.locator('.ds-seg').boundingBox())!;
  expect(Math.abs(word.y + word.height / 2 - (seg.y + seg.height / 2))).toBeLessThan(4);
  expect(seg.x).toBeGreaterThan(word.x + word.width);
  expect(box.height).toBeLessThan(80);
  expect(seg.x + seg.width).toBeLessThanOrEqual(360);
});
