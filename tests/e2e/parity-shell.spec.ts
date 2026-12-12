import { expect, test } from '@playwright/test';
import { hasOld, shoot } from './parity';

for (const which of ['old', 'new'] as const) {
  test(`parity: shell opens (${which})`, async ({ page }) => {
    test.skip(which === 'old' && !hasOld, 'old app not fetched');
    await shoot(page, which, 'shell-home', {}, async (p) => {
      await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
    });
  });
}
