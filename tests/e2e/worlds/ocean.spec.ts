// Ocean Depth: water, undo, to-dos, goal marks and the layout with empty and very full days.
import { expect, test, type Page } from '@playwright/test';
import { openWorld, SEEDS, type SeedName } from './seed';

const NAMES = ['Turtle', 'Jellyfish', 'Lanternfish', 'Anglerfish', 'Treasure'];

test('a real tap on +500 dives deeper, Come up takes it back', async ({ page }) => {
  await openWorld(page, 'ocean');
  await expect(page.locator('#wd-ml')).toHaveText('1,250');
  const sub = page.locator('.oc-sub');
  await expect(sub).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 225)');
  await page.locator('[data-add="500"]').click();
  await expect(page.locator('#wd-ml')).toHaveText('1,750');
  await expect(page.locator('#wd-left')).toHaveText('750 ml to go');
  await expect(sub).toHaveAttribute('style', /translateY\(315px\)/);
  await expect(page.locator('[data-find="Lanternfish"]')).toHaveClass(/is-found/);
  await page.locator('#wd-undo').click();
  await expect(page.locator('#wd-ml')).toHaveText('1,250');
});

test('the goal opens the chest and more water still counts', async ({ page }) => {
  await openWorld(page, 'ocean');
  for (const n of [500, 500, 250]) await page.locator(`[data-add="${n}"]`).click();
  await expect(page.locator('#wd-left')).toHaveText('Goal reached');
  await expect(page.locator('[data-find="Treasure"]')).toHaveClass(/is-found/);
  await page.locator('[data-add="100"]').click();
  await expect(page.locator('#wd-left')).toHaveText('Goal reached, 100 ml over');
  await expect(page.locator('#wd-ml')).toHaveText('2,600');
});

test('a to-do can be ticked', async ({ page }) => {
  await openWorld(page, 'ocean');
  const check = page.locator('[data-id="t1"] .td-check');
  await expect(check).toHaveAttribute('aria-checked', 'false');
  await check.click();
  await expect(check).toHaveAttribute('aria-checked', 'true');
});

test('discoveries sit at fifths of the real goal (1800)', async ({ page }) => {
  await openWorld(page, 'ocean', 'empty', {
    daily_log_settings_v1: JSON.stringify({ waterTarget: 1800, onboarded: 'existing' }),
  });
  const marks = page.locator('.oc-find');
  await expect(marks).toHaveCount(5);
  await expect(page.locator('[data-find="Turtle"]')).toContainText('360 ml to');
  for (const [i, ml] of ['720', '1,080', '1,440', '1,800'].entries())
    await expect(page.locator(`[data-find="${NAMES[i + 1]}"]`)).toHaveText(ml + ' ml');
  const tops = await marks.evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.top)));
  expect(tops).toEqual([90, 180, 270, 360, 450]);
});

test('the rope is as long as the day', async ({ page }) => {
  await openWorld(page, 'ocean');
  const h = () => page.locator('.oc-line').evaluate((e) => (e as HTMLElement).offsetHeight);
  const before = await h();
  await page.locator('[data-add="100"]').click();
  await expect(page.locator('[data-entry]')).toHaveCount(6);
  expect(await h()).toBeGreaterThan(before + 40);
});

/** Pairs of text blocks that lie on each other (the fixed tab bar is not part of the scene). */
async function overlaps(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const box: { t: string; r: DOMRect; e: Element }[] = [];
    document
      .querySelectorAll(
        '#world :is(h1, h2, p, b, .oc-entry span, .oc-oy span, .oc-bb, .oc-todo-text span, .oc-next button, #wd-undo, .oc-say)',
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
      await openWorld(page, 'ocean', seed, {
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
