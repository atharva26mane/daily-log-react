import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seed } from './seed-plans';

// Old and new, same seed, same clock, same selectors (the ids are kept): the Plans strip and every Plans sheet state.
const openSheet = async (p: Page) => {
  await expect(p.locator('#plan-strip')).toBeVisible({ timeout: 15000 });
  await p.locator('#plan-strip').click();
  await expect(p.locator('#plan-modal.open #pl-body')).toBeVisible();
};

const states: [string, boolean, (p: Page) => Promise<void>][] = [
  [
    'plans-strip',
    true,
    async (p) => {
      await expect(p.locator('#plan-strip')).toBeVisible({ timeout: 15000 });
      await p.locator('#plan-strip').scrollIntoViewIfNeeded();
    },
  ],
  ['plans-empty', false, openSheet],
  [
    'plans-empty-form',
    false,
    async (p) => {
      await openSheet(p);
      await p.locator('.pl-empty [data-act="mine"]').click();
      await p.locator('#pl-t').fill('Gain 3 kg');
    },
  ],
  ['plans-list', true, openSheet],
  [
    'plans-detail',
    true,
    async (p) => {
      await openSheet(p);
      await p.locator('.pl-card[data-plan="pl1"]').click();
      await expect(p.locator('#pl-title')).toHaveText('Plan');
    },
  ],
  [
    'plans-detail-bottom',
    true,
    async (p) => {
      await openSheet(p);
      await p.locator('.pl-card[data-plan="pl1"]').click();
      await p.locator('[data-act="delplan"]').click();
      await p.locator('[data-act="delplan"]').scrollIntoViewIfNeeded();
    },
  ],
  [
    'plans-step-todo',
    true,
    async (p) => {
      await openSheet(p);
      await p.locator('.pl-card[data-plan="pl1"]').click();
      await p.locator('[data-sid="pl1c"] [data-act="todo"]').click();
    },
  ],
  [
    'plans-complete',
    true,
    async (p) => {
      await openSheet(p);
      await p.locator('.pl-card[data-plan="pl2"]').click();
      await p.locator('[data-sid="pl2a"] [data-act="tog"]').click();
      await p.locator('[data-sid="pl2b"] [data-act="tog"]').click();
      await expect(p.locator('#toast')).toHaveText('Plan complete. Well done');
    },
  ],
];

for (const [name, withPlans, act] of states) {
  for (const which of ['old', 'new'] as const) {
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      await shoot(page, which, name, seed(withPlans), act);
    });
  }
}
