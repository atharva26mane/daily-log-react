/// <reference lib="dom" />
// R6 screenshots (390 x 844), part 2: check-in cards, Leaderboard, Plans, Snippets and the week-on-the-shore card in
// Forest light, Volcano dark and Himalaya light. Saved to env R6_OUT as <PHASE>-<name>-<theme>-<mode>.png.
import { expect, test, type Page } from '@playwright/test';
import { FIXED_NOW } from './parity';
import { openFromPlus, openSignedIn } from './helpers';
import { MEMBER } from './seed-friends';
import { seed as plansSeed } from './seed-plans';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

const PHASE = process.env.R6_PHASE || 'after';
const OUT = process.env.R6_OUT || 'test-results/r6';
const COMBOS = [
  ['forest', 'light'],
  ['volcano', 'dark'],
  ['himalaya', 'light'],
] as const;

async function open(page: Page, th: string, mode: string, social = false) {
  await page.clock.setFixedTime(FIXED_NOW);
  const base = social ? plansSeed(true) : { data: seedData(), settings: seedSettings() };
  await openSignedIn(page, {
    ...base,
    extra: {
      ...(social ? MEMBER : {}),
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
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${PHASE}-${name}-${th}-${mode}.png` });
};

for (const [th, mode] of COMBOS)
  test(`R6 more: ${th} ${mode}`, async ({ context }) => {
    test.setTimeout(120_000);
    let page = await context.newPage();
    const fresh = async () => {
      await page.close();
      page = await context.newPage();
    };
    await open(page, th, mode);
    await openFromPlus(page, 'checkin');
    await expect(page.locator('#ck .ck-card.live')).toBeVisible();
    await shot(page, 'checkin-1', th, mode);
    await page.locator('#ck [data-ck="skip"], #ck .ck-skip').first().click();
    await shot(page, 'checkin-2', th, mode);
    await page.locator('#ck [data-ck="skip"], #ck .ck-skip').first().click();
    await shot(page, 'checkin-3', th, mode);
    for (const [tile, ready] of [
      ['plans', '#plan-modal.open .pl-card'],
      ['snippets', '#sn-modal.open'],
    ] as const) {
      await fresh();
      await open(page, th, mode, true);
      await openFromPlus(page, tile);
      await expect(page.locator(ready).first()).toBeVisible();
      await shot(page, tile, th, mode);
    }
    await fresh();
    await open(page, th, mode, true);
    await page.locator('#tabbar [data-tab="more"]').click();
    await page.locator('#more-friends').click();
    await expect(page.locator('#lb-modal.open')).toBeVisible();
    await shot(page, 'leaderboard', th, mode);
    await fresh();
    await open(page, th, mode);
    await page.locator('.tab[data-tab="water"]').click();
    await page.waitForTimeout(800);
    const el = page.locator('#wr > *:visible').last();
    await el.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await shot(page, 'water-bottom', th, mode);
  });
