import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seed } from './seed-plans';

// Old and new, same seed, same clock, same selectors: the Forest strip, the Forest sheet, a picked day.
const openSheet = async (p: Page) => {
  await expect(p.locator('#fr-strip')).toBeVisible({ timeout: 15000 });
  await p.locator('#fr-strip').click();
  await expect(p.locator('#fr-modal.open .fr-svg')).toBeVisible();
};

const states: [string, (p: Page) => Promise<void>][] = [
  [
    'forest-strip',
    async (p) => {
      await expect(p.locator('#fr-strip')).toBeVisible({ timeout: 15000 });
      await p.locator('#fr-strip').scrollIntoViewIfNeeded();
    },
  ],
  ['forest-sheet', openSheet],
  [
    'forest-scene',
    async (p) => {
      await openSheet(p);
      await p.locator('#fr-modal .fr-scene').scrollIntoViewIfNeeded();
    },
  ],
  [
    'forest-pick-day',
    async (p) => {
      await openSheet(p);
      await p.locator('#fr-modal .fr-c[data-k="2026-12-09"]').click();
      await expect(p.locator('#fr-modal .fr-cap')).toContainText('Wed 9 Dec');
      await p.locator('#fr-modal .fr-legend').scrollIntoViewIfNeeded();
    },
  ],
];

for (const [name, act] of states) {
  for (const which of ['old', 'new'] as const) {
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      await shoot(page, which, name, seed(false), act);
    });
  }
}
