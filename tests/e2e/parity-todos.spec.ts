import { expect, test, type Page } from '@playwright/test';
import { openFromPlus } from './helpers';
import { hasOld, shoot } from './parity';
import { seed } from './seed-todos-history';

// Old and new, same seed, same clock, same selectors (the ids are kept): Home's to-dos (kit swipe rows since the
// Home restyle, old app PR #15) and the sheet, opened from the + sheet's To-do tile.
const openSheet = async (p: Page) => {
  await openFromPlus(p, 'todo');
  await expect(p.locator('#todo-modal.open #td-list')).toBeVisible();
};

const states: [string, (p: Page) => Promise<void>][] = [
  [
    'todos-home-card',
    async (p) => {
      await expect(p.locator('#hx-todos')).toBeVisible({ timeout: 15000 });
      await p.locator('#hx-todos').scrollIntoViewIfNeeded();
    },
  ],
  ['todos-sheet', openSheet],
  [
    'todos-sheet-row-open',
    async (p) => {
      await openSheet(p);
      await p.locator('#td-list [data-id="td5"] .td-text').click();
      await expect(p.locator('#td-list [data-id="td5"].open')).toBeVisible();
    },
  ],
  [
    'todos-sheet-show-done',
    async (p) => {
      await openSheet(p);
      await p.locator('#td-done-toggle').click();
      await p.locator('#td-done-toggle').scrollIntoViewIfNeeded();
    },
  ],
  [
    'todos-sheet-when-time',
    async (p) => {
      await openSheet(p);
      await p.locator('#td-input').fill('Water the plants');
      await p.locator('#td-when [data-when="tomorrow"]').click();
      await p.locator('#td-time').fill('17:45');
    },
  ],
  [
    'todos-all-done',
    async (p) => {
      for (const id of ['td2', 'td1', 'td3']) {
        await p.locator(`#hx-todos .ds-swipe[data-id="${id}"] .td-check`).click();
        await p.waitForTimeout(750);
      }
      await p.locator('#hx-todos').scrollIntoViewIfNeeded();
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
