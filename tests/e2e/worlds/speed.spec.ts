// The living worlds start fast and work offline: only the chosen world is fetched, the first frame already has its sky,
// and an offline start shows the whole world.
import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from '../helpers';
import { openWorld, SEEDS, WORLDS } from './seed';

// The e2e tsconfig has no DOM types: the few browser APIs used inside page.evaluate.
interface Pic {
  complete: boolean;
  naturalWidth: number;
  src: string;
  href: string;
}
interface Web {
  navigator: { serviceWorker: { controller: unknown } };
  caches: { open(name: string): Promise<{ keys(): Promise<{ url: string }[]> }> };
  document: { querySelectorAll(q: string): Iterable<Pic>; fonts: unknown };
}
const CACHE = 'daily-log-next-v1';
interface Files {
  code: string[];
  art: Record<string, string[]>;
}
const files = async (page: Page): Promise<Files> => (await page.request.get('/worlds.json')).json();

/** Every /assets/ file the page asks for from now on. */
function watchAssets(page: Page): Set<string> {
  const got = new Set<string>();
  page.on('request', (r) => {
    const p = new URL(r.url()).pathname;
    if (p.startsWith('/assets/')) got.add(p);
  });
  return got;
}

for (const world of WORLDS)
  test(`${world}: only its own pictures are fetched, and what is asked for early is used`, async ({ page }) => {
    const got = watchAssets(page);
    await openWorld(page, world);
    await expect(page.locator('#world h1, #world h2').first()).toBeVisible({ timeout: 15000 });
    await page.waitForLoadState('networkidle');
    const { art } = await files(page);
    const own = new Set(art[world]);
    const others = WORLDS.filter((w) => w !== world).flatMap((w) => art[w].filter((u) => !own.has(u)));
    expect(others.filter((u) => got.has(u))).toEqual([]);
    // everything asked for early is really on the first screen (or was on the cover before it)
    const early = await page.locator('link[as="image"]').evaluateAll((l) => l.map((x) => (x as unknown as Pic).href));
    expect(early.length).toBeGreaterThan(5);
    const seen = await page.evaluate(() => {
      const w = globalThis as unknown as Web & { getComputedStyle(e: unknown, pseudo?: string): Record<string, string> };
      return Array.from(w.document.querySelectorAll('.wd *'), (e) => {
        const s = w.getComputedStyle(e);
        return e.src + ' ' + s.backgroundImage + s.maskImage + w.getComputedStyle(e, '::before').backgroundImage;
      }).join(' ');
    });
    const cover = world === 'volcano' ? /w2_puff/ : /^$/;
    expect(early.filter((u) => !seen.includes(u) && !cover.test(u))).toEqual([]);
  });

test('the first frame has the sky of the chosen world, before the app has started', async ({ page }) => {
  // the app's own code never comes: what is painted is index.html alone
  await page.route(/\/assets\/index-.*\.js/, () => {});
  await page.clock.setFixedTime(new Date('2026-12-24T14:30:00+05:30'));
  await openSignedIn(
    page,
    { extra: { daily_log_look_v1: 'worlds', daily_log_theme_v1: 'ocean' } },
    'about:blank',
  );
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveAttribute('data-world', 'ocean');
  await expect(page.locator('html')).toHaveCSS('background-image', /linear-gradient/);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', /^#(?!fefae0)/);
});

test('previous design: nothing of the worlds is fetched', async ({ page }) => {
  const got = watchAssets(page);
  await openSignedIn(page, SEEDS.normal);
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await page.waitForLoadState('networkidle');
  const f = await files(page);
  const theirs = [...f.code, ...Object.values(f.art).flat()];
  expect(theirs.filter((u) => got.has(u))).toEqual([]);
});

test('a picture that does not load leaves no broken-picture sign', async ({ page }) => {
  await page.route(/\/assets\/w1_[^/]*\.webp/, (r) => r.abort());
  await openWorld(page, 'forest');
  await expect(page.locator('#world h1, #world h2').first()).toBeVisible({ timeout: 15000 });
  await expect
    .poll(() =>
      page.locator('#world img').evaluateAll(
        (l) =>
          (l as unknown as (Pic & { style: { visibility: string } })[]).filter(
            (i) => i.complete && !i.naturalWidth && i.style.visibility !== 'hidden',
          ).length,
      ),
    )
    .toBe(0);
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('the chosen world is stored whole, another one when it is chosen, and an offline start shows it', async ({
    page,
    context,
  }) => {
    test.setTimeout(90_000);
    await openSignedIn(page, {
      ...SEEDS.normal,
      extra: { daily_log_look_v1: 'worlds', daily_log_theme_v1: 'volcano' },
    });
    const world = page.locator('#world h1, #world h2').first();
    await expect(world).toBeVisible({ timeout: 15000 });
    const f = await files(page);
    const missing = (want: string[]) =>
      page.evaluate(
        async ([name, list]) => {
          const c = await (globalThis as unknown as Web).caches.open(name as string);
          const have = new Set((await c.keys()).map((r) => new URL(r.url).pathname));
          return (list as string[]).filter((p) => !have.has(p));
        },
        [CACHE, want] as const,
      );
    await expect.poll(() => missing([...f.code, ...f.art.volcano]), { timeout: 30000 }).toEqual([]);
    const ocean = f.art.ocean.filter((u) => !f.art.volcano.includes(u));
    expect((await missing(ocean)).length).toBe(ocean.length);

    await context.setOffline(true);
    await page.reload();
    await expect(world).toBeVisible({ timeout: 15000 });
    await expect(page.locator('html')).toHaveAttribute('data-world', 'volcano');
    const broken = () =>
      page.evaluate(() =>
        Array.from((globalThis as unknown as Web).document.querySelectorAll('#world img'))
          .filter((i) => i.complete && !i.naturalWidth)
          .map((i) => i.src),
      );
    expect(await broken()).toEqual([]);

    await context.setOffline(false);
    await page.evaluate(() => {
      (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem(
        'daily_log_theme_v1',
        'ocean',
      );
    });
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-world', 'ocean');
    await expect.poll(() => missing(f.art.ocean), { timeout: 30000 }).toEqual([]);
  });
});
