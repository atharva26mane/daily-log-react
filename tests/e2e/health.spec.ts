import { expect, test } from '@playwright/test';
import { openSignedIn } from './helpers';
import { seed } from './seed-settings';

// Ask E Part A on the website, with the phone's answer stood in by dl_health_test: the two-apps card saves the
// per-phone choice, the warning card hides for today, and Settings > Alerts lists each check with Fix on red ones.
const st = (o: object) =>
  JSON.stringify({
    notes: true,
    exact: true,
    battery: true,
    mic: true,
    fullScreen: true,
    channels: [{ id: 'reminders', name: 'Reminders', on: true }],
    others: [],
    planned: 3,
    snoozed: 0,
    nextAt: 0,
    ...o,
  });
const open = async (page: import('@playwright/test').Page, extra: Record<string, string>) => {
  const s = seed();
  await openSignedIn(page, { data: s.data, settings: s.settings, extra: { daily_log_push_v1: '1', ...extra } });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
};

test('two apps: "This app sends my alerts" saves the choice and the card goes', async ({ page }) => {
  await open(page, { dl_health_test: st({ others: ['com.daily.parn'] }) });
  const card = page.locator('#hc-dup-home');
  await expect(card).toContainText('Alerts are on in more than one app');
  await expect(card).toContainText('Parn is on this phone too');
  await page.locator('#hc-dup-here-home').click();
  await expect(card).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('dl_alerts_from'))).toBe('here');
});

test('warning card: names the problem, hides for today', async ({ page }) => {
  await open(page, { dl_health_test: st({ notes: false }), dl_alerts_from: 'here' });
  const card = page.locator('#hc-warn-home');
  await expect(card).toContainText('Some reminders may not ring');
  await expect(card).toContainText('Notifications');
  await card.locator('.ds-alert-close').click();
  await expect(card).toBeHidden();
  await page.reload();
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#hc-warn-home')).toHaveCount(0);
});

test('Settings > Alerts: each check green or red, Fix on the red ones; silent keeps no warning', async ({ page }) => {
  await open(page, {
    dl_health_test: st({ restricted: true, maker: 'samsung', others: ['com.atharva.dailylog'] }),
    dl_alerts_from: 'here',
  });
  await page.locator('.tab[data-tab="settings"]').click();
  await page.locator('#set-alerts-row').scrollIntoViewIfNeeded();
  await page.locator('#set-alerts-row').click();
  await expect(page.locator('#al-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#hc-notes')).toHaveClass(/hc-ok/);
  await expect(page.locator('#hc-battery')).toHaveClass(/hc-bad/);
  await expect(page.locator('#hc-battery')).toContainText('Fix');
  await expect(page.locator('#hc-battery')).toContainText('Never sleeping apps');
  await page.locator('#hc-from-other').click();
  expect(await page.evaluate(() => localStorage.getItem('dl_alerts_from'))).toBe('other');
  await expect(page.locator('#hc-apps-row')).toContainText('This app stays silent');
});
