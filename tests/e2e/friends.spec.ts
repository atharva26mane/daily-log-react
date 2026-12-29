import { expect, test, type Page } from '@playwright/test';
import { openFromPlus, openSignedIn } from './helpers';
import { FIXED_NOW } from './parity';
import { MEMBER, seed } from './seed-friends';

// Friends (leaderboard), group invite links and Snippets on the new app. The network is blocked, so every
// Supabase call fails: these check the offline texts, the cached board and the local checks.
async function start(page: Page, extra: Record<string, string> = {}, url = '/') {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, { ...seed(), extra }, url);
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
}
const toast = (page: Page) => page.locator('#toast');

test('leaderboard: join form from the Home friends card, nickname check, Done closes', async ({ page }) => {
  await start(page);
  // the join form shows only once the server has said "not a member" (a failed look offers Try again instead)
  await page.route('**/rest/v1/rpc/lb_me*', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      body: r.request().method() === 'OPTIONS' ? '' : '{"member":false}',
    }),
  );
  await page.locator('#hx-friends').dispatchEvent('click');
  await expect(page.locator('#lb-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#lb-week')).toHaveText('This week. 1 day left, resets Monday');
  await expect(page.locator('#lb-body h3')).toHaveText('Compete with friends');
  // The join form sets hidden on the Global/Groups switch, but the old CSS (.lb-seg { display: grid }) wins over
  // [hidden], so the old app still draws it. Same here: check the attribute, not visibility.
  await expect(page.locator('#lb-seg')).toHaveAttribute('hidden', '');
  await expect(page.locator('#lb-nick')).toHaveValue('Test User');
  await page.locator('#lb-nick').fill('A');
  await page.locator('#lb-save').click();
  await expect(toast(page)).toHaveText('Nickname needs 2 to 20 letters');
  await page.locator('#lb-body .lb-how summary').click();
  await expect(page.locator('#lb-body .lb-how table tr')).toHaveCount(5);
  await page.locator('#lb-close').click();
  await expect(page.locator('#lb-modal')).not.toHaveClass(/\bopen\b/);
});

test('leaderboard: a member sees the cached board offline', async ({ page }) => {
  await start(page, MEMBER);
  await page.locator('#open-lb-btn').dispatchEvent('click');
  await expect(page.locator('#lb-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#lb-body .lb-err')).toContainText('No internet. Showing the last board you saw.');
  await expect(page.locator('.lb-hero .lb-rank')).toHaveText('3rd');
  await expect(page.locator('.lb-gap')).toHaveText('41 points to pass Rutu.');
  await expect(page.locator('#lb-podium .lb-pod')).toHaveCount(3);
  await expect(page.locator('.lb-list .lb-row')).toHaveCount(2);
  await expect(page.locator('#lb-body .lb-note')).toHaveText('Shown as Hacker on the global board.');
  await page.locator('#lb-gl-off').click();
  await expect(page.locator('#lb-gl-off')).toHaveText('Tap again');
  await page.locator('#lb-seg [data-tab="groups"]').click();
  await expect(page.locator('#lb-seg')).toHaveAttribute('data-active', 'groups');
  await expect(page.locator('#lb-body .r5-card h3')).toHaveText('Your own league');
  await page.locator('#lb-body .r5-card [data-form="join"]').click();
  await page.locator('#lb-gcode').fill('AB');
  await page.locator('#lb-gjoin').click();
  await expect(page.locator('#lb-gcode-err')).toHaveText('The code has 6 letters');
});

test('invite link: kept until it can be opened, address cleaned', async ({ page }) => {
  await start(page, {}, '/?join=abc123');
  await expect(page.locator('#inv-modal')).toHaveClass(/\bopen\b/, { timeout: 10000 });
  // Offline: the group cannot be looked up.
  await expect(page.locator('#inv-body h3')).toHaveText('Could not open the invite');
  expect(new URL(page.url()).search).toBe('');
  expect(await page.evaluate(() => localStorage.getItem('daily_log_pending_join_v1'))).toBe('ABC123');
  await page.locator('#inv-no').click();
  await expect(page.locator('#inv-modal')).not.toHaveClass(/\bopen\b/);
  expect(await page.evaluate(() => localStorage.getItem('daily_log_pending_join_v1'))).toBe('ABC123');
});

test('snippets: strip text, empty tray from +, groups needs a nickname, Updates panel', async ({ page }) => {
  await start(page);
  // the strip is still drawn but off Home since the Home restyle (old app PR #15); the + sheet opens Snippets
  await expect(page.locator('#sn-strip')).toContainText('Share a moment with your group');
  await openFromPlus(page, 'snippets');
  await expect(page.locator('#sn-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#sn-title')).toHaveText('Snippets');
  await expect(page.locator('#sn-body h3')).toHaveText('Snippets go to a group');
  await page.locator('#sn-body [data-act="groups"]').click();
  await expect(page.locator('#sn-title')).toHaveText('Groups');
  await expect(page.locator('#sn-back')).toBeVisible();
  await expect(page.locator('#sn-body .sn-cam b')).toHaveText('Pick a nickname first');
  await page.locator('#sn-body [data-act="nick"]').click();
  await expect(page.locator('#sn-modal')).not.toHaveClass(/\bopen\b/);
  await expect(page.locator('#lb-modal')).toHaveClass(/\bopen\b/);
  await page.locator('#lb-close').click();
  // The bell (on Home; Snippets was opened from More) counts the reminder due in 32 minutes.
  await page.locator('#tabbar [data-tab="home"]').click();
  await page.locator('#open-bell-btn').dispatchEvent('click');
  await expect(page.locator('#sn-up')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#sn-up-body .sn-up-h')).toHaveText(['Reminders today']);
  await expect(page.locator('#sn-up-body [data-rem] .tx')).toHaveText('Stretch10:50 · in 32 min');
  await page.locator('#sn-up-body [data-rem]').click();
  await expect(page.locator('#sn-up')).not.toHaveClass(/\bopen\b/);
  await expect(page.locator('#rem-modal')).toHaveClass(/\bopen\b/);
});
