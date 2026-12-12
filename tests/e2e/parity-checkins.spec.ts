import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seed, TODAY } from './seed-settings';

// Old and new, same seed, same clock, same selectors: the check-in cards opened by hand from the + sheet tile.
// At 10:18 with wake 06:30 the morning deck opens; with the morning done the next one is lunch.
const openCk = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await p.locator('.tab[data-tab="add"]').click();
  await p.locator('.qa-t[data-qa="checkin"]').click();
  await expect(p.locator('#ck .ck-card[data-card]')).toBeVisible();
  await p.waitForTimeout(600);
};
const skip = async (p: Page, n: number) => {
  for (let k = 0; k < n; k++) {
    await p.locator('#ck .ck-skip').click();
    await p.waitForTimeout(450);
  }
};
const morningDone = { checkins: { [TODAY]: { wake: { at: 1 } } } };

const states: [string, (p: Page) => Promise<void>, Record<string, unknown>?][] = [
  ['checkin-wake-sleep', openCk],
  [
    'checkin-wake-face-picked',
    async (p) => {
      await openCk(p);
      await p.locator('#ck .ck-face[data-v="1"]').click();
      await p.waitForTimeout(1200);
    },
  ],
  [
    'checkin-wake-battery',
    async (p) => {
      await openCk(p);
      await skip(p, 1);
      await p.locator('#ck .ck-cell[data-v="3"]').click();
    },
  ],
  [
    'checkin-wake-urine',
    async (p) => {
      await openCk(p);
      await skip(p, 3);
      await p.locator('#ck .ck-drop[data-v="4"]').click();
    },
  ],
  [
    'checkin-wake-activity',
    async (p) => {
      await openCk(p);
      await skip(p, 5);
    },
  ],
  [
    'checkin-wake-meals',
    async (p) => {
      await openCk(p);
      await skip(p, 6);
    },
  ],
  [
    'checkin-wake-meds',
    async (p) => {
      await openCk(p);
      await skip(p, 7);
    },
  ],
  [
    'checkin-wake-done',
    async (p) => {
      await openCk(p);
      await skip(p, 7);
      await p.locator('#ck .ck-next').click();
      await expect(p.locator('#ck .ck-done')).toBeVisible();
      await p.waitForTimeout(1300);
    },
  ],
  ['checkin-lunch-food', openCk, morningDone],
  [
    'checkin-lunch-time',
    async (p) => {
      await openCk(p);
      await skip(p, 1);
    },
    morningDone,
  ],
  [
    'checkin-lunch-signals',
    async (p) => {
      await openCk(p);
      await skip(p, 2);
      await p.locator('#ck .ck-chip[data-sig="thirst"]').click();
    },
    morningDone,
  ],
];

for (const [name, act, extra] of states) {
  for (const which of ['old', 'new'] as const) {
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      await shoot(page, which, name, seed(extra), act);
    });
  }
}
