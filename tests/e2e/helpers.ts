import type { Page } from '@playwright/test';

/**
 * Opens the app as an approved user without the network, using the old app's own offline path:
 * a cached approved profile (daily_log_auth_v1) + a saved supabase-js session with the same user id,
 * and every Supabase request blocked.
 */
export async function openSignedIn(
  page: Page,
  seed: { data?: unknown; settings?: unknown; extra?: Record<string, string> } = {},
  url = '/',
) {
  await page.route('**/*.supabase.co/**', (r) => r.abort());
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('e2e-seeded')) return;
    sessionStorage.setItem('e2e-seeded', '1');
    const uid = '00000000-0000-4000-8000-000000000001';
    localStorage.setItem(
      'daily_log_auth_v1',
      JSON.stringify({ uid, email: 'test@example.com', name: 'Test', status: 'approved', ai: false, admin: false }),
    );
    localStorage.setItem('daily_log_uid_v1', uid);
    localStorage.setItem(
      'sb-xapgfsajjmrtdboukjoc-auth-token',
      JSON.stringify({
        access_token: 'x',
        refresh_token: 'y',
        expires_at: 4102444800,
        expires_in: 3600,
        token_type: 'bearer',
        user: { id: uid },
      }),
    );
    // The one-time "hold the water card" tip toast comes 3.5 s after start in both apps and would cover
    // the toast a test is waiting for, so it is marked as already shown (a seed's `extra` can undo this).
    localStorage.setItem('daily_log_tip_pour', '1');
    if (s.data) localStorage.setItem('daily_log_data_v1', JSON.stringify(s.data));
    if (s.settings) localStorage.setItem('daily_log_settings_v1', JSON.stringify(s.settings));
    for (const [k, v] of Object.entries(s.extra || {})) localStorage.setItem(k, v);
  }, seed);
  await page.goto(url);
}

/**
 * Opens a sheet from the + sheet's Quick tiles (Plans, Snippets, Forest, To-do, ...). Since the Home restyle (old
 * app PR #15) the strips and the to-do card are off Home today; the + sheet has them, in old and new alike.
 */
export async function openFromPlus(page: Page, tile: string) {
  await page.locator('#tabbar [data-tab="add"]').click();
  await page.locator(`#qa-modal .qa-t[data-qa="${tile}"]`).click();
}

/**
 * Opens the Settings page. The new app has a More tab with Settings at its bottom (ask "Simpler screens and More
 * tab", part 4); the old app (parity runs) still has a Settings tab.
 */
export async function toSettings(page: Page) {
  const old = page.locator('#tabbar [data-tab="settings"]');
  if (await old.count()) return old.click();
  await page.locator('#tabbar [data-tab="more"]').click();
  await page.locator('#more-settings').click();
}
