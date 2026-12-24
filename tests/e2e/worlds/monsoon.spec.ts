// Monsoon Ghats: water, undo, to-dos, the goal, the sky peek, and the layout with empty and very full days.
import { expect, test, type Page } from '@playwright/test';
import { openWorld, SEEDS, type SeedName } from './seed';

const ml = (page: Page) => page.locator('#wd-ml');
/** A real tap in the middle of the thing: fails if something else covers it. */
async function press(page: Page, css: string) {
  const el = page.locator(css);
  await el.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await el.click();
}
const open = (page: Page, seed: SeedName) =>
  // past the first-open questions, which cover Home on an empty day
  openWorld(page, 'monsoon', seed, {
    daily_log_settings_v1: JSON.stringify({ ...SEEDS[seed].settings, onboarded: 'existing' }),
  });

test('a rain cloud adds water and the level rises, undo takes it back', async ({ page }) => {
  await open(page, 'normal');
  await expect(ml(page)).toHaveText('1,250');
  const level = page.locator('.mg-level');
  await expect(level).toHaveAttribute('style', /translateY\(226px\)/);
  await press(page, '[data-add="500"]');
  await expect(ml(page)).toHaveText('1,750');
  await expect(page.locator('#wd-left')).toContainText('750 ml to go');
  await expect(level).toHaveAttribute('style', /translateY\(174px\)/);
  await press(page, '#wd-undo');
  await expect(ml(page)).toHaveText('1,250');
});

test('ticking a to-do on the window saves it', async ({ page }) => {
  await open(page, 'normal');
  const box = page.locator('[data-id="t1"] .td-check');
  await expect(box).toHaveAttribute('aria-checked', 'false');
  await press(page, '[data-id="t1"] .td-check');
  await expect(box).toHaveAttribute('aria-checked', 'true');
  const done = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}');
    return s.todos.find((t: { id: string }) => t.id === 't1').done;
  });
  expect(done).toBe(true);
});

test('the gates open at the goal and adding goes on', async ({ page }) => {
  await open(page, 'normal');
  const stage = page.locator('.wd-monsoon');
  await expect(stage).not.toHaveAttribute('data-reached', '1');
  for (const left of ['750', '250']) {
    await press(page, '[data-add="500"]');
    await expect(page.locator('#wd-left')).toContainText(left + ' ml to go');
  }
  await press(page, '[data-add="250"]');
  await expect(stage).toHaveAttribute('data-reached', '1');
  await expect(page.locator('#wd-left')).toContainText('gates open');
  await expect(page.locator('.mg-gates')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -34)');
  await expect(page.locator('.mg-bow-dam')).toHaveCSS('opacity', '1');
  await press(page, '[data-add="100"]');
  await expect(ml(page)).toHaveText('2,600');
});

test('marks on the wall are fifths of the real goal', async ({ page }) => {
  await open(page, 'full');
  await expect(page.locator('.mg-marks li')).toHaveText(['360', '720', '1,080', '1,440', '1,800']);
});

test('the sky button is a peek: the rain comes back by itself', async ({ page }) => {
  await open(page, 'normal');
  const sky = page.locator('#wd-sky');
  await sky.click();
  await expect(sky).toHaveAttribute('aria-pressed', 'true');
  await page.clock.runFor(21000);
  await expect(sky).toHaveAttribute('aria-pressed', 'false');
});

/** Pairs of words that lie on each other, anywhere on the page. */
function overlaps(page: Page) {
  return page.evaluate(() => {
    const boxes: { t: string; r: DOMRect }[] = [];
    const walk = document.createTreeWalker(document.querySelector('#world')!, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode;
      const el = n.parentElement!;
      if (!n.textContent!.trim() || !el.checkVisibility({ opacityProperty: true })) continue;
      const g = document.createRange();
      g.selectNodeContents(n);
      // line by line, without the empty space a font keeps above and below its letters
      for (const l of Array.from(g.getClientRects()))
        if (l.width > 1 && l.height > 1)
          boxes.push({
            t: n.textContent!.trim(),
            r: new DOMRect(l.x, l.y + l.height * 0.14, l.width, l.height * 0.72),
          });
    }
    const bad: string[] = [];
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach((b) => {
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (a.t !== b.t && w > 3 && h > 2) bad.push(a.t + ' / ' + b.t);
      }),
    );
    return bad;
  });
}

for (const seed of Object.keys(SEEDS) as SeedName[])
  for (const width of [390, 360])
    test(`${seed} day at ${width}: no sideways scroll, no text on text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page, seed);
      await expect(ml(page)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      expect(await overlaps(page)).toEqual([]);
      await expect(page.locator('[data-entry]')).toHaveCount({ empty: 0, normal: 5, full: 8 }[seed]);
      if (seed === 'empty') await expect(page.locator('#wd-undo')).toBeDisabled();
      if (seed === 'full') await expect(page.locator('#wd-earlier')).toContainText('12');
      const small = await page
        .locator('.wd-monsoon button[class*="mg-"], .mg-say button')
        .evaluateAll((els) =>
          els
            .filter((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height) < 43.9)
            .map((e) => e.className + ' ' + e.textContent),
        );
      expect(small).toEqual([]);
      // the fall is as long as the day
      const [fall, cliff] = await Promise.all(
        ['.mg-bigfall', '.mg-cliff'].map((c) => page.locator(c).evaluate((n) => n.getBoundingClientRect().height)),
      );
      expect(fall).toBeGreaterThan(cliff - 60);
    });
