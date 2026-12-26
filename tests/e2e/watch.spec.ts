import { expect, test } from '@playwright/test';
import { openSignedIn, toSettings } from './helpers';

test('the Watch switch is off at first and the fake watch logs water once', async ({ page }) => {
  await openSignedIn(page, { settings: { onboarded: 'done', alertsMigrated: true } });
  await toSettings(page);
  await page.locator('#set-adv-row').click();
  await expect(page.locator('#set-watch')).not.toBeChecked();
  await page.locator('#set-watch-row .ds-switch-track').click();
  await page.getByRole('button', { name: 'Open the fake watch' }).click();
  await page.getByRole('button', { name: '+200 ml' }).click();
  await expect(page.getByTestId('watch-total')).toContainText('200 /');
  await expect(page.getByTestId('watch-waiting')).toHaveText('0', { timeout: 15000 });
  await expect(page.getByTestId('watch-total')).toContainText('200 /');
  await page.getByTestId('fake-watch').screenshot({ path: 'test-results/fake-watch.png' });
});
