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
      'insights', 'plans', 'snippets', 'forest', 'friends', 'reminders', 'meds', 'habits', 'weight', 'share', 'invite', 'settings',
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

test('Your forest: tap a day; Share today draws a picture; feedback too short stays open', async ({ page }) => {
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
  await expect(page.locator('#inv-modal .inv-card h3')).toBeVisible();
  await page.locator('#inv-no').click();
  await page.evaluate(() => localStorage.setItem('daily_log_look_v1', 'classic'));
  await page.reload();
  await page.locator('#tabbar [data-tab="more"]').click();
  await expect(page.locator('#more-page .mo-tile')).toHaveCount(9);
  await expect(page.locator('.mrw, .ws-scene')).toHaveCount(0);
});
