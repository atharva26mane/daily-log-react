// The Water page of the living worlds: real taps, live numbers, the bottle flow, goal, over the goal, empty day, and
// a page that does not jump while it opens.
import { expect, test, type Page } from '@playwright/test';
import { NOW, openWorld, SEEDS, WORLDS, type SeedName } from './seed';

const PROFILE = { profile: { wake: '06:30', bed: '22:30' } };
async function openWater(
  page: Page,
  world: (typeof WORLDS)[number] = 'forest',
  seed: SeedName = 'normal',
  settings: Record<string, unknown> = {},
  at = NOW,
) {
  await openWorld(
    page,
    world,
    seed,
    {
      daily_log_settings_v1: JSON.stringify({ ...SEEDS[seed].settings, onboarded: 'existing', ...settings }),
      dl_wp2_ci_skip: '2026-12-24',
      daily_log_morning_v1: '2026-12-24',
    },
    at,
  );
  await page.locator('#tabbar [data-tab="water"]').click();
  await expect(page.locator('#world-water #tank')).toBeVisible();
  await expect(page.locator('.ww-scene')).toBeVisible();
  // the scene shows first; the sheets and the goal watcher come in right after
  await page.locator('#pd').waitFor({ state: 'attached' });
}
const level = (page: Page) =>
  page.locator('.ww-stage').evaluate((e) => Number(getComputedStyle(e).getPropertyValue('--f')));

for (const world of WORLDS)
  test(`${world}: a tap adds water, Undo takes it back, only this world's pictures load`, async ({ page }) => {
    const art: string[] = [];
    page.on('request', (r) => {
      if (/\/w[1-5]_.*\.webp/.test(r.url())) art.push(r.url());
    });
    await openWater(page, world);
    await expect(page.locator('#wd-ml')).toHaveText('1,250');
    await expect(page.locator('#wd-left')).toHaveText('1,250 ml to go of 2,500');
    expect(await level(page)).toBeCloseTo(0.5, 3);
    for (const n of [100, 200, 250, 500]) {
      const r = await page.locator(`[data-add="${n}"]`).boundingBox();
      expect(Math.min(r!.width, r!.height)).toBeGreaterThanOrEqual(44);
    }
    await page.locator('[data-add="250"]').click();
    await expect(page.locator('#wd-ml')).toHaveText('1,500');
    await expect(page.locator('#wd-left')).toHaveText('1,000 ml to go of 2,500');
    expect(await level(page)).toBeCloseTo(0.6, 3);
    await expect(page.locator('#tank-since')).toContainText('Since last water 00:00');
    await page.locator('#wd-undo').click();
    await expect(page.locator('#wd-ml')).toHaveText('1,250');
    await page.locator('#pal').click();
    await expect(page.locator('#pal-say')).toContainText(/ml|glass/);
    // a picture only one other world has must not have been asked for
    const own = { forest: 'w1_shell', volcano: 'w2_', himalaya: 'w3_', ocean: 'w4_', monsoon: 'w5_' };
    for (const [w, mark] of Object.entries(own))
      if (w !== world) expect(art.filter((u) => u.includes('/' + mark))).toEqual([]);
  });

test('empty day, the goal, and more after the goal', async ({ page }) => {
  await openWater(page, 'forest', 'empty', { waterTarget: 600 });
  await expect(page.locator('#wd-ml')).toHaveText('0');
  await expect(page.locator('#tank-since')).toHaveText('No water logged yet today');
  await expect(page.locator('#wd-undo')).toBeDisabled();
  expect(await level(page)).toBe(0);
  await page.locator('[data-add="500"]').click();
  await page.locator('[data-add="100"]').click();
  await expect(page.locator('#wd-left')).toHaveText('Goal of 600 ml reached');
  // the watcher in WaterLayer celebrates on the new page too
  await expect(page.locator('.ff-host')).toHaveCount(1);
  await expect(page.locator('.ww-stage')).toHaveAttribute('data-reached', '1');
  await page.locator('[data-add="200"]').click();
  await expect(page.locator('#wd-left')).toHaveText('Goal reached, 200 ml over');
  await expect(page.locator('#wd-ml')).toHaveText('800');
  expect(await level(page)).toBe(1);
});

test('holding a button changes it, holding the scene pours', async ({ page }) => {
  await openWater(page);
  const b = (await page.locator('.ww-add0').boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  await page.locator('#qk-modal.open [data-v="300"]').click();
  await page.locator('#qk-body [data-qk="save"]').click();
  await expect(page.locator('.ww-add0')).toHaveText('+300');
  await expect(page.locator('#wd-ml')).toHaveText('1,250');

  await page.mouse.move(120, 460);
  await page.mouse.down();
  await page.waitForTimeout(450);
  await page.mouse.move(120, 360, { steps: 8 });
  await expect(page.locator('.ww-tip')).toContainText('+');
  expect(await level(page)).toBeGreaterThan(0.55);
  await page.mouse.up();
  await expect(page.locator('#toast')).toContainText('Added');
  await expect(page.locator('#wd-ml')).not.toHaveText('1,250');
});

test('an open bottle drives the next step', async ({ page }) => {
  await openWater(page, 'ocean', 'normal', { ...PROFILE, bottle: { size: 750 } });
  await expect(page.locator('#wp2-plan [data-w2="log"]')).toBeVisible();
  await page.locator('#tank-bottle [data-bt="start"]').click();
  await expect(page.locator('#wp2-plan')).toContainText('Your bottle plan is on');
  await expect(page.locator('#wp2-plan [data-w2="log"]')).toHaveCount(0);
  const left = page.locator('.wr-pace-left b');
  await expect(left).toHaveText('750');
  const before = await page.locator('.wr-pace-now').innerText();
  await page.locator('[data-bp="tick"]').click();
  await expect(left).not.toHaveText('750');
  await expect(page.locator('.wr-pace-now')).not.toHaveText(before);
  await expect(page.locator('#wd-ml')).not.toHaveText('1,250');
  await page.locator('#tank-bottle [data-bt="finish"]').click();
  await expect(page.locator('#bt-title')).toHaveText('Finish bottle');
});

test('a urine colour moves the plan, the signal sheet is one short part at a time', async ({ page }) => {
  await openWater(page, 'monsoon', 'normal', PROFILE);
  await page.locator('#ww-signals input[type=range]').focus();
  await page.keyboard.press('End');
  await page.keyboard.press('Tab');
  await expect(page.locator('.ww-signals-last')).toContainText('Last visit: dark');
  await expect(page.locator('#wp2-plan')).toContainText(/darker urine/i);
  await page.locator('#ww-signal').click();
  await expect(page.locator('#ts-modal.open')).toBeVisible();
  await page.waitForTimeout(400);
  for (const p of ['Urine', 'Mood', 'Note', 'Body']) {
    await page.locator(`[data-part-tab="${p}"]`).click();
    const more = await page.locator('#ts-body').evaluate((e) => e.scrollHeight - e.clientHeight);
    expect(more, p + ' fits one screen').toBeLessThanOrEqual(60);
  }
  await page.locator('#ts-body [data-ts]:visible').nth(1).click();
  await page.locator('[data-tsa="save"]').click();
  await expect(page.locator('.ts-done')).toBeVisible();
});

test('pulling down opens the day, as on the previous design', async ({ page }) => {
  await openWater(page);
  await page.evaluate(() => {
    const el = document.querySelector('.ww-lab')!;
    const fire = (type: string, y: number) => {
      const t = new Touch({ identifier: 1, target: el, clientX: 100, clientY: y });
      el.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches: type === 'touchend' ? [] : [t],
          changedTouches: [t],
        }),
      );
    };
    fire('touchstart', 60);
    for (let y = 70; y <= 320; y += 25) fire('touchmove', y);
    fire('touchend', 320);
  });
  await expect(page.locator('#pd.open')).toBeVisible();
  await expect(page.locator('#pd-sum')).toContainText('1,250');
});

test('nothing jumps while the page opens', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __shift: number };
    w.__shift = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number; sources?: { node?: Node }[] }[])
        if ((e.sources || []).some((s) => (s.node as Element)?.closest?.('#world-water'))) w.__shift += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await openWater(page, 'volcano', 'normal', { ...PROFILE, bottle: { size: 750 } });
  const tops = () =>
    page.evaluate(() =>
      ['#tank', '#wd-ml', '.ww-add3', '#wp2-plan', '#wt-card', '#ww-signals'].map((q) =>
        Math.round(document.querySelector(q)!.getBoundingClientRect().top),
      ),
    );
  const first = await tops();
  await page.waitForTimeout(2500);
  expect(await tops()).toEqual(first);
  expect(await page.evaluate(() => (window as unknown as { __shift: number }).__shift)).toBeLessThan(0.02);
});

for (const world of WORLDS)
  test(`${world} at 360: no sideways scroll, numbers clear of each other, empty and full`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await openWater(page, world, 'full', PROFILE);
    await expect(page.locator('#wd-left')).toHaveText('Goal reached, 1,700 ml over');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const hits = await page.evaluate(() => {
      const b = [
        '.ww-lab',
        '#wd-ml',
        '#wd-left',
        '.ww-more',
        '#wd-undo',
        '.ww-add0',
        '.ww-add1',
        '.ww-add2',
        '.ww-add3',
      ].map((q) => [q, document.querySelector(q)!.getBoundingClientRect()] as const);
      return b.flatMap(([p, r], i) =>
        b
          .slice(i + 1)
          .filter(
            ([, s]) =>
              Math.min(r.right, s.right) - Math.max(r.left, s.left) > 3 &&
              Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 3,
          )
          .map(([q]) => p + ' | ' + q),
      );
    });
    // .ww-more is a wide box: only its words count, and they are left of the undo button
    expect(hits.filter((h) => h !== '.ww-more | #wd-undo')).toEqual([]);
  });

// Dark mode turns the Water page's words light. By day the glow behind them stayed white, so on a bright sky (Monsoon
// above all) "Water today" and the amount were faint. The glow must be dark whenever the words are light.
for (const world of WORLDS)
  test(`${world} dark by day: the words on the sky have a dark glow behind them`, async ({ page }) => {
    await openWorld(page, world, 'normal', {
      daily_log_settings_v1: JSON.stringify({ ...SEEDS.normal.settings, onboarded: 'existing' }),
      daily_log_ds_v1: JSON.stringify({ mode: 'dark' }),
      dl_wp2_ci_skip: '2026-12-24',
      daily_log_morning_v1: '2026-12-24',
    });
    await page.locator('#tabbar [data-tab="water"]').click();
    await expect(page.locator('#world-water .ww-lab')).toBeVisible();
    const light = await page.locator('#world-water .ww-stage').evaluate((e) => {
      const lum = (c: string) => {
        const [r, g, b] = (c.match(/[\d.]+/g) || ['0', '0', '0']).map(Number);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      };
      const lab = e.querySelector('.ww-lab') as HTMLElement;
      const shadow = getComputedStyle(lab).textShadow;
      return { ink: lum(getComputedStyle(lab).color), glow: lum(shadow.match(/rgba?\([^)]+\)/)?.[0] || '') };
    });
    expect(light.ink).toBeGreaterThan(0.7);
    expect(light.glow).toBeLessThan(0.3);
  });

// Dark mode dims each world's scenery. In Himalaya the dimming sat on the whole header, so "Good night", the date, the
// bell and the week flags turned grey. Nothing that holds words may carry that filter.
for (const world of WORLDS)
  test(`${world} dark: the scenery is dimmed, the Home words are not`, async ({ page }) => {
    await openWorld(
      page,
      world,
      'normal',
      {
        daily_log_settings_v1: JSON.stringify({ ...SEEDS.normal.settings, onboarded: 'existing' }),
        daily_log_ds_v1: JSON.stringify({ mode: 'dark' }),
        dl_wp2_ci_skip: '2026-12-24',
        daily_log_morning_v1: '2026-12-24',
      },
      '2026-12-24T21:00:00+05:30',
    );
    const h1 = page.locator('#world h1').first();
    await expect(h1).toBeVisible();
    const dimmed = await h1.evaluate((el) => {
      const out: string[] = [];
      for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
        const f = getComputedStyle(n).filter;
        if (f && f !== 'none') out.push((n.className || n.tagName) + ': ' + f);
      }
      return out;
    });
    expect(dimmed).toEqual([]);
  });
