// Stars to Rooftop: water and the kite, undo, to-dos, the road, and the layout with empty and very full days.
import { expect, test, type Page } from '@playwright/test';
import { openWorld, SEEDS, type SeedName } from './seed';

const climb = (page: Page) =>
  page.locator('.him-kite').evaluate((e) => -parseFloat((e as HTMLElement).style.transform.slice(11)));

test('a real tap on +500 lifts the kite, Wind back takes it back', async ({ page }) => {
  await openWorld(page, 'himalaya');
  await expect(page.locator('#wd-ml')).toHaveText('1,250');
  const low = await climb(page);
  await page.locator('[data-add="500"]').click();
  await expect(page.locator('#wd-ml')).toHaveText('1,750');
  await expect(page.locator('#wd-left')).toContainText('750 more');
  expect(await climb(page)).toBe(low + 55);
  // the kite and the reels are on the screen together
  await expect(page.locator('.him-kite')).toBeInViewport({ ratio: 1 });
  await page.locator('#wd-undo').click();
  await expect(page.locator('#wd-ml')).toHaveText('1,250');
  expect(await climb(page)).toBe(low);
});

test('the goal raises the flag and more water still counts', async ({ page }) => {
  await openWorld(page, 'himalaya');
  await expect(page.locator('.him-pole')).toHaveCount(0);
  for (const n of [500, 500, 250]) await page.locator(`[data-add="${n}"]`).click();
  await expect(page.locator('#wd-left')).toContainText('Goal reached, your flag is flying');
  await expect(page.locator('.him-pole')).toHaveCount(1);
  await expect(page.locator('.him-flag.is-today .him-fly')).toHaveCount(1);
  await page.locator('[data-add="100"]').click();
  await expect(page.locator('#wd-ml')).toHaveText('2,600');
  await expect(page.locator('#wd-left')).toContainText('100 ml over');
});

test('a to-do on the line can be ticked', async ({ page }) => {
  await openWorld(page, 'himalaya');
  const check = page.locator('[data-id="t1"] .td-check');
  await expect(check).toHaveAttribute('aria-checked', 'false');
  await check.click();
  await expect(check).toHaveAttribute('aria-checked', 'true');
});

test('the astronaut speaks', async ({ page }) => {
  await openWorld(page, 'himalaya');
  await expect(page.locator('.him-bubble')).toBeHidden();
  await page.getByRole('button', { name: 'Astronaut' }).click();
  await expect(page.locator('.him-bubble')).toHaveText('I can see your kite from up here!');
});

test('the road is as long as the day', async ({ page }) => {
  await openWorld(page, 'himalaya');
  const h = () => page.locator('.him-ghat').evaluate((e) => (e as HTMLElement).offsetHeight);
  const before = await h();
  await page.locator('[data-add="100"]').click();
  await page.locator('[data-add="100"]').click();
  await expect(page.locator('[data-entry]')).toHaveCount(7);
  expect(await h()).toBe(before + 190);
});

/** Pairs of text blocks that lie on each other (the fixed tab bar is not part of the scene). */
async function overlaps(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const box: { t: string; r: DOMRect; e: Element }[] = [];
    document
      .querySelectorAll(
        '#world :is(h1, h2, p, .him-flag b, .him-mile, .him-what span, .him-cloth-text, .td-check, .him-reel b, #wd-next button, #wd-todos-all, #wd-undo, .wd-say, .wd-extras > *, .wd-foot button)',
      )
      .forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.width > 1 && r.height > 1) box.push({ t: (e.textContent || e.className).trim(), r, e });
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
    test(`${seed} day at ${width}: no sideways scroll, no text on text, big enough buttons`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openWorld(page, 'himalaya', seed);
      await expect(page.locator('#wd-ml')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      expect(await overlaps(page)).toEqual([]);
      const small = await page.locator('#world button:not(.wd-extras button)').evaluateAll((els) =>
        els
          .map((e) => ({ n: e.id || e.className, r: e.getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && (r.width < 44 || r.height < 44))
          .map(({ n, r }) => `${n} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`),
      );
      expect(small).toEqual([]);
      if (seed === 'full') {
        await expect(page.locator('[data-entry]')).toHaveCount(8);
        await expect(page.locator('#wd-earlier')).toContainText('12 earlier');
        await expect(page.locator('[data-id]')).not.toHaveCount(0);
      }
      if (seed === 'empty') {
        await expect(page.locator('#wd-undo')).toBeDisabled();
        await expect(page.getByText('Nothing on the line')).toBeVisible();
      }
    });
