import { expect, test } from '@playwright/test';
import { openSignedIn } from './helpers';

test('shows the Google sign-in screen when signed out', async ({ page }) => {
  await page.route('**/*.supabase.co/**', (r) => r.abort());
  await page.goto('/');
  await expect(page.locator('#auth-gate')).toHaveAttribute('data-st', /signin|error/);
});

test('opens offline for a cached approved user and switches tabs', async ({ page }) => {
  await openSignedIn(page);
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#auth-gate')).toHaveCount(0);
  for (const t of ['water', 'history', 'settings', 'home']) {
    await page.locator(`.tab[data-tab="${t}"]`).click();
    await expect(page.locator(`.tab[data-tab="${t}"]`)).toHaveClass(/\bon\b/);
  }
  await page.screenshot({ path: 'test-results/shell-home.png' });
});
