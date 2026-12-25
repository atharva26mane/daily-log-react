// Volcano to Foundry: water, undo, to-dos, the tank level and the layout with empty and very full days.
import { expect, test, type Page } from '@playwright/test';
import { openWorld, SEEDS, type SeedName } from './seed';

test('a real tap on +500 fills the tank, Undo takes it back', async ({ page }) => {
  await openWorld(page, 'volcano');
  await expect(page.locator('#wd-ml')).toHaveText('1,250');
  const sea = page.locator('.vo-sea');
  await expect(sea).toHaveAttribute('style', /translateY\(89px\)/);
  await page.locator('[data-add="500"]').click();
  await expect(page.locator('#wd-ml')).toHaveText('1,750');
  await expect(page.locator('#wd-left')).toHaveText('750 ml to go');
  await expect(sea).toHaveAttribute('style', /translateY\(56px\)/);
  await page.locator('#wd-undo').click();
  await expect(page.locator('#wd-ml')).toHaveText('1,250');
});

test('at the goal today hangs on the chain as steel, and more water still counts', async ({ page }) => {
  await openWorld(page, 'volcano');
  const today = page.locator('[data-day="2026-12-24"]');
  await expect(today).not.toHaveClass(/is-steel/);
  for (const n of [500, 500, 250]) await page.locator(`[data-add="${n}"]`).click();
  await expect(page.locator('#wd-left')).toHaveText('Goal reached');
  await expect(today).toHaveClass(/is-steel/);
  await page.locator('[data-add="100"]').click();
  await expect(page.locator('#wd-ml')).toHaveText('2,600');
  await expect(page.locator('#wd-left')).toHaveText('Goal reached, 100 ml over');
});

test('a to-do can be ticked', async ({ page }) => {
  await openWorld(page, 'volcano');
  const check = page.locator('[data-id="t1"] .td-check');
  await expect(check).toHaveAttribute('aria-checked', 'false');
  await check.click();
  await expect(check).toHaveAttribute('aria-checked', 'true');
});

test('the lava grows with the day and every time tag floats on it', async ({ page }) => {
  await openWorld(page, 'volcano', 'full');
  await expect(page.locator('[data-entry]')).toHaveCount(8);
  // the stretch is measured again once the fonts are in
  await expect(async () => {
    const r = await page.evaluate(() => {
      const deep = document.querySelector<HTMLElement>('.vo-deep')!;
      const tile = parseFloat(getComputedStyle(deep).backgroundSize.split(' ')[1]);
      const xs = Array.from(document.querySelectorAll<HTMLElement>('.vo-entry')).map((n) =>
        parseFloat(n.style.getPropertyValue('--x')),
      );
      return { half: (2 * deep.offsetHeight) / tile, xs };
    });
    // an odd number of pieces: the stretch ends exactly where the painted end begins
    expect(Math.round(r.half) % 2).toBe(1);
    expect(Math.abs(r.half - Math.round(r.half))).toBeLessThan(0.05);
    expect(Math.round(r.half)).toBeGreaterThan(1);
    expect(Math.min(...r.xs)).toBeGreaterThan(190);
    expect(Math.max(...r.xs)).toBeLessThan(332);
  }).toPass({ timeout: 5000 });
});

/** Pairs of text blocks that lie on each other (the fixed tab bar is not part of the scene). */
async function overlaps(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const box: { t: string; r: DOMRect; e: Element }[] = [];
    document
      .querySelectorAll(
        '#world :is(h1, h2, p, b, .vo-tag, .vo-ing span, .vo-today, .vo-todo-text span, .vo-next button, .vo-head button, .vo-fire, .vo-bell, #wd-undo, .vo-say)',
      )
      .forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.width > 1 && r.height > 1) box.push({ t: (e.textContent || 'say').trim(), r, e });
      });
    box.forEach((a, i) =>
      box.slice(i + 1).forEach((b) => {
        if (a.e.contains(b.e) || b.e.contains(a.e)) return;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 2 && h > 2) out.push(a.t + ' | ' + b.t);
      }),
    );
    return out;
  });
}

for (const seed of Object.keys(SEEDS) as SeedName[])
  for (const width of [390, 360])
    test(`${seed} day at ${width}: no sideways scroll, no text on text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      // past the first-open questions, which cover Home on an empty day
      await openWorld(page, 'volcano', seed, {
        daily_log_settings_v1: JSON.stringify({ ...SEEDS[seed].settings, onboarded: 'existing' }),
      });
      await expect(page.locator('#wd-ml')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      expect(await overlaps(page)).toEqual([]);
      if (seed === 'full') {
        await expect(page.locator('[data-entry]')).toHaveCount(8);
        await expect(page.locator('#wd-earlier')).toHaveText('12 earlier');
      }
      if (seed === 'empty') await expect(page.locator('#wd-undo')).toBeDisabled();
    });
