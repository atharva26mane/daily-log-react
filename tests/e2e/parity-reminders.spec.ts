import { expect, test, type Page } from '@playwright/test';
import { toSettings } from './helpers';
import { hasOld, shoot } from './parity';
import { seed } from './seed-settings';

// Old and new, same seed, same clock, same selectors: Settings > Reminders.
const openRem = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await toSettings(p);
  await p.locator('#set-rem-row').click();
  await expect(p.locator('#rem-modal')).toHaveClass(/\bopen\b/);
};

const states: [string, (p: Page) => Promise<void>, Record<string, unknown>?][] = [
  ['reminders-sheet', openRem],
  [
    'reminders-list',
    async (p) => {
      await openRem(p);
      await p.locator('#rem-list').scrollIntoViewIfNeeded();
    },
  ],
  [
    'reminders-edit-row',
    async (p) => {
      await openRem(p);
      await p.locator('#rem-list [data-id="r1"]').click({ position: { x: 60, y: 20 } });
      await expect(p.locator('#re-label')).toBeVisible();
      await p.locator('#rem-list').scrollIntoViewIfNeeded();
    },
  ],
  [
    'reminders-add-days',
    async (p) => {
      await openRem(p);
      await p.locator('#rem-label').fill('Call mum');
      await p.locator('#rem-days [data-d="6"]').click();
      await p.locator('#rem-days [data-d="0"]').click();
      await p.locator('#rem-days').scrollIntoViewIfNeeded();
    },
  ],
  [
    'reminders-mode-2h',
    async (p) => {
      await openRem(p);
      await p.locator('#rem-mode [data-m="120"]').click();
    },
  ],
  ['reminders-empty', openRem, { reminders: { water: { on: true, mode: 'smart' }, custom: [] } }],
];

for (const [name, act, extra] of states) {
  for (const which of ['old', 'new'] as const) {
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      await shoot(page, which, name, seed(extra), act);
    });
  }
}
