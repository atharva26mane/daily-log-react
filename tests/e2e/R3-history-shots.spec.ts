/// <reference lib="dom" />
// Screenshots for the owner: History (top, day picked, search, best and worst, weekly sheet) and the Insights sheet
// at 390 x 844 in Forest light, Volcano dark and Himalaya light. Saved to test-results/r3/<PHASE>-<name>-<theme>-<mode>.png
// (PHASE comes from the R3_PHASE env var, "before" or "after"). No pixel assertion.
import { expect, test, type Page } from '@playwright/test';
import { histSheet, openSignedIn, openWeek, toSettings } from './helpers';
import { FIXED_NOW } from './parity';
import { seed } from './seed-todos-history';

const PHASE = process.env.R3_PHASE || 'after';
const COMBOS = [
  ['forest', 'light'],
  ['volcano', 'dark'],
  ['himalaya', 'light'],
] as const;

async function open(page: Page, theme: string, mode: string) {
  const s = seed();
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, {
    ...s,
    extra: { daily_log_theme_v1: theme, daily_log_ds_v1: JSON.stringify({ mode }) },
  });
  await page.locator('#tabbar .tab[data-tab="history"]').click();
  await expect(page.locator('#history-screen')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(900);
}
const shot = async (page: Page, name: string, th: string, mode: string) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: `test-results/r3/${PHASE}-${name}-${th}-${mode}.png` });
};
const scrollTo = (page: Page, sel: string) =>
  page.evaluate((q) => document.querySelector(q)?.scrollIntoView({ block: 'start' }), sel);

for (const [th, mode] of COMBOS)
  test(`R3 shots: ${th} ${mode}`, async ({ page }) => {
    test.setTimeout(90_000);
    await open(page, th, mode);
    await shot(page, 'history-top', th, mode);
    await page.evaluate('window.scrollTo(0, 560)');
    await shot(page, 'history-mid', th, mode);
    await page.evaluate('window.scrollTo(0, 1e6)');
    await shot(page, 'history-bottom', th, mode);
    await histSheet(page, 'all');
    await page.evaluate("document.querySelector('#p5-all')?.scrollIntoView({ block: 'start' })");
    await shot(page, 'alldays-top', th, mode);
    if (await page.locator('#p5-more').count()) {
      await page.locator('#p5-more').scrollIntoViewIfNeeded();
      await shot(page, 'alldays-more-button', th, mode);
      await page.locator('#p5-more').click();
      await page.evaluate('window.scrollTo(0, 1e6)');
      await shot(page, 'alldays-after-more', th, mode);
    }
    await page.keyboard.press('Escape');
    await page.evaluate('window.scrollTo(0, 0)');
    await histSheet(page, 'search');
    await page.locator('#p5-q, [data-testid="hist-search"] input').first().fill('banana');
    await page.waitForTimeout(400);
    await scrollTo(page, '#p5-search');
    await shot(page, 'history-search', th, mode);
    await page.keyboard.press('Escape');
    await page.evaluate('window.scrollTo(0, 0)');
    await openWeek(page);
    await expect(page.locator('#wk-modal')).toHaveClass(/\bopen\b/);
    await shot(page, 'weekly-sheet', th, mode);
    await page.locator('#wk-modal [data-wk="close"]').click();
    if (await page.locator('#insights-modal.open').count()) await page.locator('#insights-close-btn').click();
    await toSettings(page);
    await page.locator('.sq-tile[data-go="open-insights-btn"]').click();
    await expect(page.locator('#insights-modal.open #ins-stats')).toBeVisible({ timeout: 15000 });
    await shot(page, 'insights-top', th, mode);
    await page.evaluate(() => {
      const s = document.querySelector('#insights-modal .sheet');
      if (s) s.scrollTop = 1e6;
    });
    await shot(page, 'insights-bottom', th, mode);
  });
