/// <reference lib="dom" />
// The Water tab after the redesign (R1): the layout rules of src/design/RULES.md, checked in the browser.
import { expect, test, type Page } from '@playwright/test';
import { openP2, P2_NOW, p2Data, p2Settings } from './seed-p2';

const day = { profile: { wake: '06:30', bed: '22:30', goals: [] } };
const none = () => p2Settings({ wp2: { on: false } });
const plan1 = () => p2Settings({ wp2: { on: false }, waterPlan: { on: true, gap: 20, remind: 'all', acts: [] } });
const bottle = () =>
  p2Settings({
    bottle: { size: 750 },
    bottleOpen: { start: new Date(2026, 11, 11, 9, 30).getTime(), size: 750 },
  });

async function water(page: Page, settings: Record<string, unknown>, theme = 'forest', mode = 'light') {
  await openP2(page, { theme, mode, settings, data: p2Data() });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await page.locator('#tabbar [data-tab="water"]').click();
  await expect(page.locator('#tank')).toBeVisible();
}

test('no "No water yet today" card above the hero; the hero is the first card', async ({ page }) => {
  await water(page, none());
  await expect(page.locator('#nudge')).toHaveCount(0);
  const kids = await page.locator('#wr > *:visible').evaluateAll((els) => els.map((e) => e.id));
  expect(kids[0]).toBe('tank');
});

test('the plan and bottle set-up boxes are list-row cards outside the hero', async ({ page }) => {
  await water(page, none());
  for (const id of ['#wp-card', '#tank-bottle .ds-row-card']) {
    const row = page.locator(id);
    await expect(row).toBeVisible();
    expect(await row.evaluate((e) => !!e.closest('#tank'))).toBe(false);
    expect(await row.evaluate((e) => e.classList.contains('ds-row-card'))).toBe(true);
  }
  await expect(page.locator('#wp-card')).toContainText('Set up');
  await expect(page.locator('#tank-bottle')).toContainText('Set up');
});

test('the plan row shows its status once set up', async ({ page }) => {
  await water(page, plan1());
  await expect(page.locator('#wp-card')).toContainText('Drank it');
  await expect(page.locator('#wp-card')).not.toContainText('Set up');
});

test('the bottle row shows its status once set up', async ({ page }) => {
  await water(page, bottle());
  await expect(page.locator('#tank-bottle')).toContainText('750 ml bottle');
  await expect(page.locator('#tank-bottle')).toContainText('Finish');
  await expect(page.locator('#tank-bottle')).not.toContainText('Set up');
  // 48 min in with nothing drunk: safe catch-up steps, never more than 250 ml at a time.
  await expect(page.locator('#bt-pace')).toContainText(/Catching up: 750 ml left, at most 250 ml every \d+ min\./);
  await expect(page.locator('#bt-pace')).toContainText('Drank it');
});

for (const [name, make] of [
  ['plan', () => p2Settings(day)],
  ['none', none],
  ['v1 plan', plan1],
  ['bottle', bottle],
] as const)
  test(`rules on the Water tab: ${name}`, async ({ page }) => {
    await water(page, make());
    // no card inside a card
    expect(
      await page.locator('.wr .ds-card .ds-card, .wr .ds-row-card .ds-card, .wr .ds-card .ds-row-card').count(),
    ).toBe(0);
    // one filled primary button
    expect(await page.locator('.wr .ds-btn--primary:visible').count()).toBeLessThanOrEqual(1);
    // every visible button in the column is at least 44 px
    const small = await page.locator('.wr button:visible').evaluateAll((els) =>
      els
        .map((e) => ({ t: (e.textContent || '').trim().slice(0, 20), r: e.getBoundingClientRect() }))
        .filter((x) => x.r.height < 43.5 || x.r.width < 43.5)
        .map((x) => x.t + ' ' + Math.round(x.r.width) + 'x' + Math.round(x.r.height)),
    );
    expect(small).toEqual([]);
    // nothing wider than the phone
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide).toBeLessThanOrEqual(390);
  });

test('the Water tab follows dark mode (Volcano dark)', async ({ page }) => {
  await water(page, none(), 'volcano', 'dark');
  const [bg, hero] = await page.evaluate(() => [
    getComputedStyle(document.body).backgroundColor,
    getComputedStyle(document.getElementById('tank') as HTMLElement).backgroundColor,
  ]);
  const lum = (c: string) => {
    const m = c.match(/\d+(\.\d+)?/g) || ['255', '255', '255'];
    return (+m[0] + +m[1] + +m[2]) / 3;
  };
  expect(lum(bg)).toBeLessThan(80);
  expect(lum(hero)).toBeLessThan(100);
});

test('the quick buttons still add water and the plan row opens the plan sheet', async ({ page }) => {
  await water(page, none());
  await expect(page.locator('#tank-ml')).toHaveText('550');
  // the number counts up with GSAP, which needs the clock to run on from the fixed moment
  await page.clock.setSystemTime(P2_NOW);
  await page.locator('#tank-quick .quick-btn').nth(1).click();
  await expect(page.locator('#tank-ml')).toHaveText('750');
  await page.locator('#wp-card').click();
  await expect(page.locator('#wp-modal.open')).toBeVisible();
});
