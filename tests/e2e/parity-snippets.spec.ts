import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seed } from './seed-friends';

// Old and new, same seed, same clock, same selectors: the Snippets sheet, its groups view and the Updates panel.
// The network is blocked (see parity-friends.spec.ts for why old and new show different offline texts).
const ready = async (p: Page) => expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
const click = (id: string) => async (p: Page) => {
  await ready(p);
  await p.locator('#' + id).dispatchEvent('click');
};

const states: [string, (p: Page) => Promise<void>][] = [
  ['snippets-strip', ready],
  [
    'snippets-tray',
    async (p) => {
      await click('sn-strip')(p);
      await expect(p.locator('#sn-modal')).toHaveClass(/\bopen\b/);
    },
  ],
  [
    'snippets-groups',
    async (p) => {
      await click('sn-strip')(p);
      await expect(p.locator('#sn-modal')).toHaveClass(/\bopen\b/);
      await p.locator('#sn-groups-btn').click();
    },
  ],
  [
    'snippets-updates',
    async (p) => {
      await click('open-bell-btn')(p);
      await expect(p.locator('#sn-up')).toHaveClass(/\bopen\b/);
    },
  ],
];

for (const [name, act] of states)
  for (const which of ['old', 'new'] as const)
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      await shoot(page, which, name, seed(), act);
    });
