// Service worker, manifest and offline start (FEATURES sections 36 and 37), on the NEW app only.
// Service workers are blocked for the other specs (playwright.config.ts); this file allows them.
import { expect, test } from '@playwright/test';
import { openSignedIn } from './helpers';

test.use({ serviceWorkers: 'allow' });

const CACHE = 'daily-log-next-v1';

// The e2e tsconfig has no DOM types: the few browser APIs used inside page.evaluate.
// (Written inline as `(globalThis as unknown as Web)` because evaluate sends only the function's own text.)
interface Web {
  navigator: { serviceWorker: { ready: Promise<{ scope: string }>; controller: unknown } };
  caches: {
    keys(): Promise<string[]>;
    open(name: string): Promise<{ keys(): Promise<{ url: string }[]> }>;
  };
}

test('the service worker installs and fills its cache', async ({ page }) => {
  await openSignedIn(page, { settings: { onboarded: 'done' } });
  await expect(page.locator('#root > *').first()).toBeAttached({ timeout: 15000 });
  const scope = await page.evaluate(
    async () => (await (globalThis as unknown as Web).navigator.serviceWorker.ready).scope,
  );
  expect(new URL(scope).pathname).toBe('/');
  await expect
    .poll(
      () => page.evaluate(async (name) => (await (globalThis as unknown as Web).caches.keys()).includes(name), CACHE),
      { timeout: 15000 },
    )
    .toBe(true);
  const cached = await page.evaluate(async (name) => {
    const c = await (globalThis as unknown as Web).caches.open(name);
    return (await c.keys()).map((r: { url: string }) => new URL(r.url).pathname);
  }, CACHE);
  expect(cached).toEqual(expect.arrayContaining(['/', '/index.html', '/manifest.webmanifest', '/icon-192.png']));
  expect(cached.some((p) => /^\/assets\/index-.*\.js$/.test(p))).toBe(true);
});

test('the manifest is linked and has the new name', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link#pwa-manifest').getAttribute('href');
  expect(href).toBe('/manifest.webmanifest');
  const res = await request.get(href!);
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m.name).toBe('Daily Log Next');
  expect(m.short_name).toBe('Daily Log Next');
  expect(m.shortcuts).toHaveLength(4);
});

test('opens offline after the first visit', async ({ page, context }) => {
  await openSignedIn(page, { settings: { onboarded: 'done' } });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await page.evaluate(async () => {
    await (globalThis as unknown as Web).navigator.serviceWorker.ready;
  });
  // the worker takes over the open page (clients.claim) and has stored the app files
  await page.waitForFunction(() => !!(globalThis as unknown as Web).navigator.serviceWorker.controller, null, {
    timeout: 15000,
  });
  await expect
    .poll(
      () =>
        page.evaluate(async (name) => {
          const c = await (globalThis as unknown as Web).caches.open(name);
          return (await c.keys()).some((r) => /\/assets\/index-.*\.js$/.test(r.url));
        }, CACHE),
      { timeout: 15000 },
    )
    .toBe(true);
  const notes: string[] = [];
  page.on('console', (m) => notes.push('console ' + m.type() + ': ' + m.text()));
  page.on('pageerror', (e) => notes.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => notes.push('failed: ' + r.url() + ' ' + (r.failure()?.errorText || '')));
  await context.setOffline(true);
  await page.reload().catch((e: Error) => notes.push('reload: ' + e.message));
  try {
    await expect(page.locator('#root > *').first()).toBeAttached({ timeout: 15000 });
  } catch (e) {
    // Print what the offline page shows, so a CI failure says why.
    const what = await page
      .evaluate(() => {
        const d = (globalThis as unknown as { document: { title: string; body: { innerText: string } } }).document;
        return d.title + ' | ' + d.body.innerText.slice(0, 300);
      })
      .catch((x: Error) => 'evaluate: ' + x.message);
    console.log('PWA-DEBUG url=' + page.url() + ' page=' + what + '\n' + notes.slice(0, 30).join('\n'));
    throw e;
  }
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await context.setOffline(false);
});
