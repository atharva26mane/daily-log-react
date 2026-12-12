// Code splitting (src/app/Screens.tsx): History, Settings, the Water view and every sheet come in their own
// files, loaded right after the first screen. These check that nothing waits on them in a way a person could
// notice: a link that opens a sheet, a tap right after start, the pages, and an offline start.
import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { FIXED_NOW } from './parity';
import { seed } from './seed-todos-history';

async function start(page: Page, url = '/') {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, seed(), url);
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
}

test('a ?go=todo link opens the to-do sheet', async ({ page }) => {
  await start(page, '/?go=todo');
  await expect(page.locator('#todo-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#td-input')).toBeVisible();
});

test('a tap on + right after start opens the + sheet', async ({ page }) => {
  await start(page);
  await page.locator('.tab[data-tab="add"]').click();
  await expect(page.locator('#qa-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#qa-input')).toBeVisible();
});

test('Water, History and Settings show when their tab is tapped', async ({ page }) => {
  await start(page);
  await page.locator('.tab[data-tab="water"]').click();
  await expect(page.locator('#tank')).toBeVisible();
  await page.locator('#tabbar .tab[data-tab="history"]').click();
  await expect(page.locator('[data-testid="screen-history"]')).toBeVisible();
  await page.locator('.tab[data-tab="settings"]').click();
  await expect(page.locator('#settings-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('.page-skel')).toHaveCount(0);
});

// The e2e tsconfig has no DOM types: the few browser APIs used inside page.evaluate.
interface Web {
  navigator: { serviceWorker: { ready: Promise<unknown>; controller: unknown } };
  caches: { open(name: string): Promise<{ keys(): Promise<{ url: string }[]> }> };
  fetch(u: string): Promise<{ text(): Promise<string> }>;
}

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });

  test('every split file is stored on the first visit, so an offline start has all screens', async ({
    page,
    context,
  }) => {
    await start(page);
    await page.waitForFunction(() => !!(globalThis as unknown as Web).navigator.serviceWorker.controller, null, {
      timeout: 15000,
    });
    // the files index.html names: the first file, the CSS, the supabase preload and every split file
    const named = await page.evaluate(async () => {
      const html = await (await (globalThis as unknown as Web).fetch('/index.html')).text();
      return Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), (m) => m[1]);
    });
    expect(named.some((p) => /^\/assets\/water-.*\.js$/.test(p))).toBe(true);
    await expect
      .poll(
        () =>
          page.evaluate(async (want) => {
            const c = await (globalThis as unknown as Web).caches.open('daily-log-next-v1');
            const have = new Set((await c.keys()).map((r) => new URL(r.url).pathname));
            return want.filter((p) => !have.has(p));
          }, named),
        { timeout: 20000 },
      )
      .toEqual([]);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
    await page.locator('.tab[data-tab="water"]').click();
    await expect(page.locator('#tank')).toBeVisible();
    await page.locator('#tabbar .tab[data-tab="history"]').click();
    await expect(page.locator('[data-testid="screen-history"]')).toBeVisible();
    await context.setOffline(false);
  });
});
