import { expect, test, type Page } from '@playwright/test';
import { openWorld, WORLDS } from './seed';

// More and what it opens, in the living worlds, by real taps.
const row = (rank: number, name: string, points: number, me = false) => ({
  rank, name, points, anon: false, daily: [80, 60, 40, 20], perfect: 0, is_me: me,
});
const ME = JSON.stringify({ member: true, nickname: 'Hacker', anonymous: false, in_global: true });
const board = (rows: unknown[]) => ({
  daily_log_lb_me_v1: ME,
  daily_log_lb_cache_v1: JSON.stringify({ global: { week: '2026-12-21', rows } }),
});
const more = async (page: Page) => {
  await page.locator('#tabbar [data-tab="more"]').click();
  await expect(page.locator('#more-page .mrw')).toBeVisible();
};
const noSideways = async (page: Page, sel: string) =>
  expect(await page.locator(sel).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);

for (const w of WORLDS)
  test(`${w}: every place is on the page, big enough to tap, nothing sticks out at 360`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await openWorld(page, w);
    await more(page);
    const ids = await page.locator('#more-page button[id^="more-"]').evaluateAll((els) =>
      els.map((e) => {
        const b = e.getBoundingClientRect();
        return [e.id, b.width >= 44 && b.height >= 44 && b.left >= 0 && b.right <= innerWidth] as const;
      }),
    );
    expect(ids.map((x) => x[0].slice(5))).toEqual([
      'insights', 'plans', 'snippets', 'forest', 'friends', 'reminders', 'meds', 'habits', 'weight', 'counts', 'share', 'invite', 'settings',
    ]);
    expect(ids.filter((x) => !x[1])).toEqual([]);
    await noSideways(page, 'html');
    await page.locator('#more-settings').click();
    await expect(page.locator('#settings-modal')).toBeVisible();
  });

test('each place opens its own sheet over More', async ({ page }) => {
  await openWorld(page, 'ocean');
  await more(page);
  for (const [id, sheet, close] of [
    ['plans', '#plan-modal', '#pl-close'],
    ['snippets', '#sn-modal', '#sn-close'],
    ['forest', '#fr-modal', '[data-fr="close"]'],
    ['friends', '#lb-modal', '#lb-close'],
    ['share', '#share-modal', '#share-close'],
  ]) {
    await page.locator('#more-' + id).click();
    await expect(page.locator(sheet)).toHaveClass(/\bopen\b/);
    await expect(page.locator(sheet + ' .ws-scene')).toBeVisible();
    await noSideways(page, sheet + ' .sheet');
    await page.locator(sheet + ' ' + close).click();
    await expect(page.locator(sheet)).not.toHaveClass(/\bopen\b/);
  }
});

test('a plan: made here, a step ticked, and More shows it at once', async ({ page }) => {
  await openWorld(page, 'forest');
  await more(page);
  await expect(page.locator('#more-plans small')).toHaveText('Pick a big goal');
  await page.locator('#more-plans').click();
  await expect(page.locator('#plan-modal .ws-note h3')).toHaveText('No plans yet');
  await page.locator('#plan-modal [data-act="mine"]').click();
  await page.locator('#pl-t').fill('Gain 3 kg');
  await page.locator('#plan-modal [data-act="create"]').click();
  for (const t of ['Buy oats', 'Weigh in on Sunday']) {
    await page.locator('#pl-newstep').fill(t);
    await page.locator('#pl-addstep button').click();
  }
  await page.locator('#plan-modal .pl-chk').first().click();
  await expect(page.locator('#plan-modal .pl-step').first()).toHaveClass(/done/);
  await page.locator('#pl-close').click();
  await expect(page.locator('#more-plans small')).toHaveText('1 of 2 steps done');
});

test('friends offline: the last board stays, my points and place follow a drink at once', async ({ page }) => {
  await openWorld(page, 'monsoon', 'normal', board([row(1, 'Vedant', 700), row(2, 'Rutu', 100), row(3, 'Hacker', 1, true), row(4, 'DJ', 0)]));
  await more(page);
  const pts = async (sel: string) => parseInt((await page.locator(sel).innerText()).replace(/\D/g, ''), 10);
  const before = await pts('#more-friends small');
  await page.locator('#more-friends').click();
  await expect(page.locator('#lb-offline')).toContainText('No internet');
  await expect(page.locator('#lb-body .lb-hero-pts b')).toHaveText(String(before));
  await expect(page.locator('#lb-body .lb-rank')).toHaveAttribute('aria-label', 'Rank 2');
  await page.locator('#lb-close').click();
  await page.locator('#tabbar [data-tab="home"]').click();
  await page.locator('#world [data-add="500"]').click();
  await more(page);
  await expect.poll(() => pts('#more-friends small')).toBeGreaterThan(before);
  const after = await pts('#more-friends small');
  await page.locator('#more-friends').click();
  await expect(page.locator('#lb-body .lb-hero-pts b')).toHaveText(String(after));
});

test('30 friends with very long nicknames fit at 360; an empty cache says offline with a way to try again', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const rows = Array.from({ length: 30 }, (_, i) =>
    row(i + 1, i === 17 ? 'Hacker' : 'Venkatanarasimharaju' + i, 690 - i * 5, i === 17),
  );
  await openWorld(page, 'himalaya', 'normal', board(rows));
  await more(page);
  await page.locator('#more-friends').click();
  await expect(page.locator('#lb-body .lb-row')).toHaveCount(27);
  await noSideways(page, '#lb-modal .sheet');
  await page.locator('#lb-seg [data-tab="groups"]').click();
  await expect(page.locator('#lb-body h3')).toHaveText('Your own league');
});

test('on the board but nothing saved and no internet', async ({ page }) => {
  await openWorld(page, 'volcano', 'empty', { daily_log_lb_me_v1: ME });
  await more(page);
  await page.locator('#more-friends').click();
  await expect(page.locator('.ws-note#lb-offline h3')).toHaveText('No internet right now', { timeout: 15000 });
  await page.locator('#lb-retry').click();
  await expect(page.locator('.ws-note#lb-offline')).toBeVisible({ timeout: 15000 });
  await page.locator('#lb-close').click();
  await page.locator('#more-snippets').click();
  await expect(page.locator('#sn-offline h3')).toBeVisible({ timeout: 15000 });
});

test('Your forest: tap a day; Share today draws a picture; no Admin for others', async ({ page }) => {
  await openWorld(page, 'ocean');
  await more(page);
  await page.locator('#more-forest').click();
  await page.locator('#fr-modal [data-k="2026-12-21"]').click();
  await expect(page.locator('#fr-modal .fr-cap')).toContainText('Goal reached');
  await page.locator('#fr-modal [data-fr="close"]').click();
  await page.locator('#more-share').click();
  await expect(page.locator('#share-img')).toBeVisible({ timeout: 15000 });
  await page.locator('#share-close').click();
  await page.locator('#more-settings').click();
  // Admin is only for the admin
  await expect(page.locator('#admin-modal')).toHaveCount(0);
  await expect(page.locator('#settings-modal')).not.toContainText('Admin');
});

test('a group join link opens the invite; the previous design has none of the new things', async ({ page }) => {
  await openWorld(page, 'forest', 'normal', { daily_log_pending_join_v1: 'ABC234' });
  await expect(page.locator('#inv-modal')).toHaveClass(/\bopen\b/, { timeout: 20000 });
  await expect(page.locator('#inv-modal .inv-card h3')).toHaveText('No internet right now');
  await page.locator('#inv-again').click();
  await expect(page.locator('#inv-again')).toBeVisible();
  await page.locator('#inv-no').click();
  await page.evaluate(() => localStorage.setItem('daily_log_look_v1', 'classic'));
  await page.reload();
  await page.locator('#tabbar [data-tab="more"]').click();
  await expect(page.locator('#more-page .mo-tile')).toHaveCount(10);
  await expect(page.locator('.mrw, .ws-scene')).toHaveCount(0);
});

// ---- with the server answering ----
const G = { id: 'g1', name: 'Hub Boys', code: 'ABC234', members: 7 };
const snip = (id: string, sender_name: string, seen: boolean, mine = false) => ({
  id, group_id: 'g1', group_name: 'Hub Boys', sender_name, stamp: '24 DEC · 1.2 L', mine, seen, views: 2, reacts: 1,
  created_at: '2026-12-24T07:00:00Z', expires_at: '2026-12-25T07:00:00Z', last_react: null, my_kind: null, my_note: null,
});
async function server(page: Page, points: { v: number }) {
  const answers: Record<string, () => unknown> = {
    lb_me: () => JSON.parse(ME),
    lb_my_groups: () => [G],
    lb_global: () => [row(1, 'Vedant', points.v), row(2, 'Hacker', 1, true)],
    lb_group_board: () => [row(1, 'Vedant', points.v), row(2, 'Rutu', 60), row(3, 'Hacker', 1, true), row(4, 'DJ', 2)],
    lb_group_peek: () => [{ ...G, inviter: 'Vedant', joined: false, is_full: false }],
    sn_feed: () => [snip('s1', 'Vedant', false), snip('s2', 'Venkatanarasimharaju', false), snip('s3', 'Rutu', true), snip('s4', 'You', true, true)],
  };
  await page.route('**/*.supabase.co/**', (r) => {
    if (r.request().method() === 'OPTIONS')
      return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const fn = /\/rpc\/(\w+)/.exec(r.request().url())?.[1] || '';
    const headers = { 'access-control-allow-origin': '*' };
    if (answers[fn]) return r.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(answers[fn]()) });
    return r.abort();
  });
  await page.reload();
}
const PEOPLE = ['pending', 'approved', 'blocked'].map((status, i) => ({
  id: 'p' + i, name: 'Person ' + i, email: 'person' + i + '@example.com', status, is_admin: false, ai_access: i === 1,
  created_at: '2026-12-01T07:00:00Z', last_seen: '2026-12-24T07:00:00Z',
}));
const shot = (page: Page, n: string) =>
  process.env.MORE_SHOTS ? page.screenshot({ path: process.env.MORE_SHOTS + '/' + n + '.png' }) : Promise.resolve();

test('online: new snippets are counted on More, the group board and its code show, friends\' points come by themselves', async ({ page }) => {
  const points = { v: 500 };
  await openWorld(page, 'monsoon', 'normal', board([]));
  await server(page, points);
  await more(page);
  await expect(page.locator('#more-snippets')).toContainText('2 new to open', { timeout: 15000 });
  await page.locator('#more-snippets').click();
  await expect(page.locator('#sn-body .sn-pol')).toHaveCount(4);
  await page.waitForTimeout(6000);
  await noSideways(page, '#sn-modal .sheet');
  const ws = await page.locator('#sn-body .sn-pol').evaluateAll((els) => els.map((e) => (e as HTMLElement).offsetWidth));
  expect(new Set(ws).size).toBe(1);
  await shot(page, 'snippets');
  await page.locator('#sn-groups-btn').click();
  await expect(page.locator('#sn-body .sn-gcard')).toContainText('ABC234');
  await shot(page, 'sn-groups');
  await page.locator('#sn-close').click();
  await page.locator('#more-friends').click();
  await page.locator('#lb-seg [data-tab="groups"]').click();
  await expect(page.locator('#lb-body .lb-code')).toContainText('ABC234');
  await expect(page.locator('#lb-body .lb-podium')).toContainText('500 pts');
  await page.waitForTimeout(700);
  await shot(page, 'group');
  points.v = 640;
  await page.clock.fastForward(61000);
  await expect(page.locator('#lb-body .lb-podium')).toContainText('640 pts');
});

test('the admin sees people and feedback', async ({ page }) => {
  await openWorld(page, 'forest', 'normal', {
    daily_log_auth_v1: JSON.stringify({ uid: '00000000-0000-4000-8000-000000000001', email: 't@example.com', name: 'T', status: 'approved', ai: false, admin: true }),
  });
  await more(page);
  await page.locator('#more-settings').click();
  await page.locator('#set-admin-row').click();
  await expect(page.locator('#admin-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#adm-retry')).toBeVisible({ timeout: 15000 });
  await page.route('**/rest/v1/profiles**', (r) =>
    r.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      contentType: 'application/json',
      body: r.request().method() === 'OPTIONS' ? '' : JSON.stringify(PEOPLE),
    }),
  );
  await page.locator('#adm-retry').click();
  await expect(page.locator('#adm-list .adm-card')).toHaveCount(3);
  await noSideways(page, '#admin-modal .sheet');
  await shot(page, 'admin');
});
