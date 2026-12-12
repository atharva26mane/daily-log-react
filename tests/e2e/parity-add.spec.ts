import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seed } from './seed-add';

// Old and new, same seed, same clock, same selectors: the + sheet and the Add / Edit entry sheet.
const plus = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await p.locator('.tab[data-tab="add"]').click();
  await expect(p.locator('#qa-modal.open .qa-sheet')).toBeVisible();
};
const addEntry = async (p: Page) => {
  await plus(p);
  await p.locator('.qa-t[data-qa="entry"]').click();
  await expect(p.locator('#entry-modal.open #entry-text-input')).toBeVisible();
};

const states: [string, (p: Page) => Promise<void>][] = [
  ['add-quick-sheet', plus],
  [
    'add-quick-sheet-bottom',
    async (p) => {
      await plus(p);
      await p.locator('#qa-cats').scrollIntoViewIfNeeded();
    },
  ],
  ['add-entry-empty', addEntry],
  [
    'add-entry-typed',
    async (p) => {
      await addEntry(p);
      await p.locator('#entry-text-input').fill('water 300');
    },
  ],
  [
    'add-entry-category',
    async (p) => {
      await plus(p);
      await p.locator('#qa-cats .qa-cat[data-cat="sleep"]').click();
      await expect(
        p.locator('#entry-modal.open .cchip.on, #entry-modal.open [data-v][aria-checked="true"]'),
      ).toBeVisible();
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
