/// <reference lib="dom" />
// R6 screenshots (390 x 844) of the water sheets, the Forest sheet and the Water tab, in Forest light, Volcano dark and
// Himalaya light. Saved to env R6_OUT (default test-results/r6) as <PHASE>-<name>-<theme>-<mode>.png. No pixel assertion.
import { expect, test, type Page } from '@playwright/test';
import { FIXED_NOW } from './parity';
import { openFromPlus, openSignedIn } from './helpers';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

const PHASE = process.env.R6_PHASE || 'after';
const OUT = process.env.R6_OUT || 'test-results/r6';
const COMBOS = [
  ['forest', 'light'],
  ['volcano', 'dark'],
  ['himalaya', 'light'],
] as const;
const day = { profile: { wake: '06:30', bed: '22:30' } };

async function open(page: Page, th: string, mode: string, settings: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, {
    data: seedData(),
    settings: seedSettings(settings),
    extra: {
      dl_wp2_ci_skip: TODAY,
      daily_log_tip_pour: '1',
      daily_log_morning_v1: TODAY,
      daily_log_theme_v1: th,
      daily_log_ds_v1: JSON.stringify({ mode }),
    },
  });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(500);
}
const shot = async (page: Page, name: string, th: string, mode: string) => {
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/${PHASE}-${name}-${th}-${mode}.png` });
};
const water = (page: Page) => page.locator('.tab[data-tab="water"]').click();

for (const [th, mode] of COMBOS)
  test(`R6 sheets: ${th} ${mode}`, async ({ context }) => {
    let page = await context.newPage();
    const fresh = async () => {
      await page.close();
      page = await context.newPage();
    };
    test.setTimeout(120_000);
    // water sizes
    await open(page, th, mode);
    await page.locator('.tab[data-tab="settings"]').click();
    await page.locator('#set-wsz-row').click();
    await expect(page.locator('#ws-modal.open')).toBeVisible();
    await shot(page, 'water-sizes', th, mode);
    // bottle: set the size
    await fresh();
    await open(page, th, mode);
    await water(page);
    await page.locator('#tank-bottle [data-bt="setup"]').click();
    await expect(page.locator('#bt-modal.open')).toBeVisible();
    await shot(page, 'bottle-size', th, mode);
    // bottle: finish
    await fresh();
    await open(page, th, mode, {
      bottle: { size: 750 },
      bottleOpen: { start: new Date(2026, 11, 12, 9, 30).getTime(), size: 750 },
    });
    await water(page);
    await page.locator('#tank-bottle [data-bt="finish"]').click();
    await expect(page.locator('#bt-modal.open')).toBeVisible();
    await shot(page, 'bottle-finish', th, mode);
    // water plan: setup, then the plan
    await fresh();
    await open(page, th, mode, { ...day, wp2: { on: false } });
    await water(page);
    await page.locator('#wp-card').click();
    await expect(page.locator('#wp-modal.open')).toBeVisible();
    await shot(page, 'plan-setup', th, mode);
    await page.evaluate(() => {
      const s = document.querySelector('#wp-modal .sheet');
      if (s) s.scrollTop = 1e6;
    });
    await shot(page, 'plan-setup-bottom', th, mode);
    await page.locator('#wp-body [data-wp="save"]').click();
    await expect(page.locator('#wp-tl')).toBeVisible();
    await shot(page, 'plan-view', th, mode);
    // Home: the Water title
    await page.reload();
    await shot(page, 'home', th, mode);
    // Water tab: the week on the shore
    await water(page);
    await page.evaluate(() => {
      const y = (document.querySelector('#shore') as HTMLElement | null)?.getBoundingClientRect().top ?? 0;
      const all = [document.scrollingElement, ...Array.from(document.querySelectorAll('#main-screen, .screen'))];
      for (const e of all) if (e) e.scrollTop += y - 120;
      window.scrollBy(0, y - 120);
    });
    await shot(page, 'shore', th, mode);
    // Forest sheet
    await openFromPlus(page, 'forest');
    await expect(page.locator('#fr-body')).toBeVisible();
    await shot(page, 'forest', th, mode);
  });
