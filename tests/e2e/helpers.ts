import { expect, type Page } from '@playwright/test';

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
    // Every spec written before the living worlds checks the previous design, which stays as the way back.
    // A worlds spec seeds extra: { daily_log_look_v1: 'worlds' }.
    localStorage.setItem('daily_log_look_v1', 'classic');
    // the one-time "New look" notice (worlds look only); its own spec seeds this empty
    localStorage.setItem('daily_log_look_seen_v1', '1');
    // this phone has had its first real sync (the network is blocked here, and onboarding waits for that)
    localStorage.setItem('daily_log_sync_v1', '1');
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
  // Plans, Snippets and Forest moved to the More tab (ask "Simpler screens and More tab", part 5)
  const more = page.locator('#tabbar [data-tab="more"]');
  if (['plans', 'snippets', 'forest'].includes(tile) && (await more.count())) {
    await more.click();
    await page.locator(`#more-${tile}`).click();
    return;
  }
  await page.locator('#tabbar [data-tab="add"]').click();
  const t = page.locator(`#qa-modal .qa-t[data-qa="${tile}"]`);
  await expect(page.locator('#qa-modal')).toHaveClass(/\bopen\b/);
  // tiles the user has not picked sit under the + sheet's More row
  const moreRow = page.locator('#qa-more-row');
  if (!(await t.isVisible()) && (await moreRow.count()) && (await moreRow.getAttribute('aria-expanded')) !== 'true')
    await moreRow.click();
  await t.click();
}

/**
 * Opens one of History's sheets (search, best and worst day, all days). The new app keeps them behind header
 * buttons (ask "Simpler screens and More tab", part 1); the old app (parity runs) shows them on the page.
 */
export async function histSheet(page: Page, which: 'search' | 'bw' | 'all') {
  const b = page.locator(which === 'all' ? '#hist-all-btn' : `#hist-open-${which}`);
  if (!(await b.count())) return;
  await b.click();
  await expect(page.locator(`#hist-${which}-sheet.is-open`)).toBeVisible();
  await page.waitForTimeout(350);
}

/** Opens the weekly summary: from History in the old app, from Insights ("See my week") in the new one. */
export async function openWeek(page: Page) {
  const old = page.locator('#wk-hist [data-wk="open"]');
  if (await old.count()) return old.click();
  await openInsightsMenu(page);
  await page.locator('#ins-see-week').click();
}

/**
 * Opens the Reminders sheet to manage reminders: More > Reminders in the new app (ask "Simpler screens and More tab",
 * part 6: reminders are added from + and managed from More); the Settings row in the old app.
 */
export async function openReminders(page: Page) {
  const more = page.locator('#tabbar [data-tab="more"]');
  if (await more.count()) {
    await more.click();
    await page.locator('#more-reminders').click();
  } else {
    await toSettings(page);
    await page.locator('#set-rem-row').click();
  }
  await expect(page.locator('#rem-modal')).toHaveClass(/\bopen\b/);
}

/** Opens Insights: More > Insights in the new app, the Settings tile where there is no More tab. */
export async function openInsightsMenu(page: Page) {
  const more = page.locator('#tabbar [data-tab="more"]');
  if (await more.count()) {
    await more.click();
    await page.locator('#more-insights').click();
    return;
  }
  await toSettings(page);
  await page.locator('.sq-tile[data-go="open-insights-btn"]').click();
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

/** Settings > Advanced is closed until tapped (new app); a no-op where it does not exist or is open. */
export async function openAdvanced(page: Page) {
  await openFold(page, '#set-adv-row');
}

/** Opens a closed fold row once Settings has drawn it (new app); a no-op where the row does not exist. */
async function openFold(page: Page, sel: string) {
  const b = page.locator(sel);
  // Settings draws a moment after its tab is tapped; the old app (parity runs) has no such row
  await page
    .locator(`${sel}, #settings-modal .r4-group`)
    .first()
    .waitFor({ timeout: 8000 })
    .catch(() => {});
  if (!(await b.count())) return;
  if ((await b.getAttribute('aria-expanded')) === 'false') await b.click();
  await expect(b).toHaveAttribute('aria-expanded', 'true');
}

/** Settings > Water and meals > Dynamic water plan opens to show the switch and the times (new app). */
export async function openPlanTimes(page: Page) {
  await openFold(page, '#set-times-row');
}

// the join form shows only once the server has said "not a member"
export async function notMember(page: Page) {
  await page.route('**/rest/v1/rpc/lb_me*', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      body: r.request().method() === 'OPTIONS' ? '' : '{"member":false}',
    }),
  );
}
