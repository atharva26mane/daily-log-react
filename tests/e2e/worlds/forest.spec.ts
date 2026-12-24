// Forest to Shore: real taps change the scene, and no text runs over another from an empty day to a very full one.
import { expect, test, type Page } from '@playwright/test';
import { openWorld, type SeedName } from './seed';

test.beforeEach(async ({ page }) => {
  await page.route(/open-meteo/, (r) => r.abort());
});

test('a stone adds water, undo takes it back, the tide follows', async ({ page }) => {
  await openWorld(page, 'forest');
  await expect(page.locator('.wd-forest')).toBeVisible();
  await expect(page.locator('#wd-ml')).toHaveText('1,250');
  const tide = () => page.locator('.fo-sea').evaluate((e: HTMLElement) => parseFloat(e.style.transform.slice(11)));
  const before = await tide();
  await page.locator('[data-add="500"]').click();
  await expect(page.locator('#wd-ml')).toHaveText('1,750');
  await expect(page.locator('#wd-left')).toContainText('750 to go');
  expect(await tide()).toBeLessThan(before);
  await expect(page.locator('.fo-entry')).toHaveCount(6);
  await page.locator('#wd-undo').click();
  await expect(page.locator('#wd-ml')).toHaveText('1,250');
  expect(await tide()).toBe(before);
});

test('the goal has its moment and more can still be added', async ({ page }) => {
  await openWorld(page, 'forest');
  for (let i = 0; i < 3; i++) await page.locator('[data-add="500"]').click();
  await expect(page.locator('#wd-ml')).toHaveText('2,750');
  await expect(page.locator('#wd-left')).toContainText('Goal reached');
  await expect(page.locator('.fo-says')).toContainText('Party time!');
});

test('a to-do is ticked and saved', async ({ page }) => {
  await openWorld(page, 'forest');
  const check = page.locator('[data-id="t1"] .td-check');
  await expect(check).toHaveAttribute('aria-checked', 'false');
  await check.click();
  await expect(check).toHaveAttribute('aria-checked', 'true');
  const done = await page.evaluate(
    () => JSON.parse(localStorage.getItem('daily_log_settings_v1')!).todos.find((t: { id: string }) => t.id === 't1').done,
  );
  expect(done).toBe(true);
});

test('a peek at another time and weather goes back by itself', async ({ page }) => {
  await openWorld(page, 'forest');
  const w = page.locator('.wd-forest');
  await expect(w).toHaveAttribute('data-part', 'day');
  await page.locator('#wd-peek-time').click();
  await page.locator('#wd-peek-sky').click();
  await expect(w).toHaveAttribute('data-part', 'dusk');
  await expect(w).toHaveAttribute('data-weather', 'rain');
  await page.clock.fastForward(13_000);
  await expect(w).toHaveAttribute('data-part', 'day');
  await expect(w).not.toHaveAttribute('data-weather', 'rain');
});

/** Text blocks (real content, not scenery) that lie over each other. */
function overlaps(page: Page) {
  return page.evaluate(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('.wd-forest h1 span, .wd-forest h2, .wd-forest p, .wd-forest button, .wd-say')).filter(
      (e) => !e.matches('.fo-trees, #wd-crab') && !e.closest('[hidden], .ds-scrim, .fo-says') && e.getBoundingClientRect().height > 0,
    );
    const bad: string[] = [];
    els.forEach((a, i) =>
      els.slice(i + 1).forEach((b) => {
        if (a.contains(b) || b.contains(a)) return;
        const p = a.getBoundingClientRect();
        const q = b.getBoundingClientRect();
        // the stones' shadows may touch: 8 px
        const x = Math.min(p.right, q.right) - Math.max(p.left, q.left);
        const y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        if (x > 8 && y > 3) bad.push(a.textContent + ' | ' + b.textContent + ' ' + x + 'x' + y);
      }),
    );
    return bad;
  });
}

for (const seed of ['empty', 'normal', 'full'] as SeedName[])
  for (const width of [390, 360])
    test(`${seed} day at ${width}: nothing overlaps, no sideways scroll, big enough buttons`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openWorld(page, 'forest', seed);
      await expect(page.locator('#wd-ml')).toBeVisible();
      expect(await overlaps(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      const small = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>('.wd-forest button'))
          .filter((b) => !b.closest('.wd-extras, .wd-foot'))
          .map((b) => ({ id: b.id || b.className || b.textContent, r: b.getBoundingClientRect() }))
          .filter((b) => b.r.width && (b.r.width < 43.5 || b.r.height < 43.5))
          .map((b) => b.id + ' ' + b.r.width + 'x' + b.r.height),
      );
      expect(small).toEqual([]);
      // the root ends at the "now" ring and every ring sits in the root's column
      const gap = await page.evaluate(() => {
        const t = document.querySelector('.fo-tail')!.getBoundingClientRect();
        const n = document.querySelector('.fo-ring-now')!.getBoundingClientRect();
        return Math.abs(t.top - (n.top + n.height / 2));
      });
      expect(gap).toBeLessThan(3);
      if (seed === 'full') await expect(page.locator('#wd-earlier')).toContainText('12 earlier');
    });
