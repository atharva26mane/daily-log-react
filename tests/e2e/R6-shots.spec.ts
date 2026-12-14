/// <reference lib="dom" />
// R6 screenshots for the owner (390 x 844): Forest light, Volcano dark, Himalaya light. Saved to
// test-results/r6/ (or env R6_OUT) as <PHASE>-<name>-<theme>-<mode>.png (PHASE = env R6_PHASE, "before" or "after"). No pixel assertion.
import { expect, test, type Page } from '@playwright/test';
import { histSheet, openSignedIn } from './helpers';
import { FIXED_NOW } from './parity';
import { seed } from './seed-todos-history';

const PHASE = process.env.R6_PHASE || 'after';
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
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(700);
}
const shot = async (page: Page, name: string, th: string, mode: string) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${process.env.R6_OUT || 'test-results/r6'}/${PHASE}-${name}-${th}-${mode}.png` });
};

for (const [th, mode] of COMBOS)
  test(`R6 shots: ${th} ${mode}`, async ({ page }) => {
    test.setTimeout(90_000);
    await open(page, th, mode);
    await page.locator('#tabbar [data-tab="add"]').click();
    await expect(page.locator('#qa-modal')).toBeVisible();
    await shot(page, 'add-sheet', th, mode);
    await page.reload();
    await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
    await page.locator('#tabbar .tab[data-tab="history"]').click();
    await expect(page.locator('#history-screen')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(700);
    await histSheet(page, 'search');
    await page.locator('#p5-q, [data-testid="hist-search"] input').first().fill('banana');
    await page.waitForTimeout(400);
    await shot(page, 'history-search', th, mode);
  });
