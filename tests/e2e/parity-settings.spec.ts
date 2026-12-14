import { expect, test, type Page } from '@playwright/test';
import { toSettings } from './helpers';
import { hasOld, shoot } from './parity';
import { seed } from './seed-settings';

// Old and new, same seed, same clock, same selectors: the Settings page (top and bottom) and its sheets.
const openSettings = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await toSettings(p);
  await expect(p.locator('#settings-modal')).toHaveClass(/\bopen\b/);
};
const sheet = (row: string, modal: string) => async (p: Page) => {
  await openSettings(p);
  await p.locator(row).click();
  await expect(p.locator(modal)).toHaveClass(/\bopen\b/);
};

const states: [string, (p: Page) => Promise<void>][] = [
  ['settings-page', openSettings],
  [
    'settings-page-app',
    async (p) => {
      await openSettings(p);
      await p.locator('#set-ts-row').scrollIntoViewIfNeeded();
    },
  ],
  [
    'settings-page-bottom',
    async (p) => {
      await openSettings(p);
      await p.locator('#set-invite-row, #set-fb-row').last().scrollIntoViewIfNeeded();
    },
  ],
  [
    'settings-signout-armed',
    async (p) => {
      await openSettings(p);
      await p.locator('#set-signout-row').click();
    },
  ],
  ['settings-theme', sheet('#set-theme-row', '#theme-modal')],
  ['settings-backup', sheet('#set-backup-row', '#backup-modal')],
  ['settings-ai', sheet('#set-ai-row', '#ai-modal')],
  ['settings-categories', sheet('#set-cats-row', '#cats-modal')],
];

for (const [name, act] of states) {
  for (const which of ['old', 'new'] as const) {
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      await shoot(page, which, name, seed(), act);
    });
  }
}
