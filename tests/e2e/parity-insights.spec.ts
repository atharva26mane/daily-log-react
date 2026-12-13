import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seed } from './seed-todos-history';

// Old and new, same seed, same clock, same selectors: the Insights sheet, opened from the Settings quick tile.
const openInsights = async (p: Page) => {
  await p.locator('#tabbar .tab[data-tab="settings"]').click();
  await p.locator('.sq-tile[data-go="open-insights-btn"]').click();
  await expect(p.locator('#insights-modal.open #ins-stats')).toBeVisible({ timeout: 15000 });
};

const states: [string, (p: Page) => Promise<void>][] = [
  ['insights-top', openInsights],
  [
    'insights-heat',
    async (p) => {
      await openInsights(p);
      await p.locator('#ins-heat').scrollIntoViewIfNeeded();
    },
  ],
  [
    'insights-weight',
    async (p) => {
      await openInsights(p);
      await p.locator('#tr-box').scrollIntoViewIfNeeded();
    },
  ],
  [
    'insights-sleep',
    async (p) => {
      await openInsights(p);
      await p.locator('#tr-seg').getByText('Sleep', { exact: true }).click();
      await p.locator('#tr-box').scrollIntoViewIfNeeded();
    },
  ],
  [
    'insights-stool',
    async (p) => {
      await openInsights(p);
      await p.locator('#tr-seg').getByText('Stool', { exact: true }).click();
      await p.locator('#ins-copy-week').scrollIntoViewIfNeeded();
    },
  ],
];

for (const [name, act] of states) {
  for (const which of ['old', 'new'] as const) {
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      await shoot(page, which, name, seed(), act);
    });
  }
}
