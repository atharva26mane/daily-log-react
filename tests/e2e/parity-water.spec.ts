import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

// Old and new, same seed, same clock (Sat 12 Dec 2026, 10:18), same selectors: the Water view of the today
// page (tank, quick buttons, bottle, dynamic plan card, water walk) and the water sheets.
const extra = {
  dl_wp2_ci_skip: TODAY,
  daily_log_tip_pour: '1',
  daily_log_morning_v1: TODAY,
};
const day = {
  profile: { wake: '06:30', bed: '22:30' },
  mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
};
/** The dynamic water plan (wp2) is on: it needs wake and sleep times. */
const wp2 = () => ({ data: seedData(), settings: seedSettings({ ...day }), extra });
/** wp2 off and the older water plan on (its card in the tank and its timeline). */
const v1 = () => ({
  data: seedData(),
  settings: seedSettings({ ...day, wp2: { on: false }, waterPlan: { on: true, gap: 20, remind: 'all', acts: [] } }),
  extra,
});
/** No plan at all: the nudge banner shows. */
const none = () => ({ data: seedData(), settings: seedSettings({ wp2: { on: false } }), extra });
/** A bottle is open since 09:30. */
const bottle = () => ({
  data: seedData(),
  settings: seedSettings({
    ...day,
    bottle: { size: 750 },
    bottleOpen: { start: new Date('2026-12-12T09:30:00').getTime(), size: 750 },
  }),
  extra,
});

const toWater = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await p.locator('.tab[data-tab="water"]').click();
  await expect(p.locator('#tank')).toBeVisible();
  await p.evaluate('window.scrollTo(0, 0)');
};
const longPress = async (p: Page, sel: string) => {
  const b = p.locator(sel);
  await b.scrollIntoViewIfNeeded();
  const r = await b.boundingBox();
  if (!r) throw new Error('no box for ' + sel);
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(800);
  await p.mouse.up();
};

const states: [string, () => ReturnType<typeof wp2>, (p: Page) => Promise<void>][] = [
  ['water-tank', wp2, toWater],
  [
    'water-plan-card',
    wp2,
    async (p) => {
      await toWater(p);
      await p.locator('#wp2-plan').scrollIntoViewIfNeeded();
    },
  ],
  [
    'water-walk-card',
    wp2,
    async (p) => {
      await toWater(p);
      await p.locator('#wt-card').scrollIntoViewIfNeeded();
    },
  ],
  [
    'water-walk-sheet',
    wp2,
    async (p) => {
      await toWater(p);
      await p.locator('#wt-open').click();
      await expect(p.locator('#wt-modal.open #wt-sh-t')).toBeVisible();
    },
  ],
  ['water-nudge', none, toWater],
  [
    'water-v1-timeline',
    v1,
    async (p) => {
      await toWater(p);
      await p.locator('#wp-tl').scrollIntoViewIfNeeded();
    },
  ],
  [
    'water-v1-plan-sheet',
    v1,
    async (p) => {
      await toWater(p);
      await p.locator('#wp-card').click();
      await expect(p.locator('#wp-modal.open .sheet-title')).toHaveText('Water plan');
    },
  ],
  [
    'water-v1-setup-sheet',
    v1,
    async (p) => {
      await toWater(p);
      await p.locator('#wp-card').click();
      await p.locator('#wp-body [data-wp="edit"]').first().click();
      await expect(p.locator('#wp-modal.open .sheet-title')).toHaveText('Your water plan');
    },
  ],
  [
    'water-quick-sheet',
    wp2,
    async (p) => {
      await toWater(p);
      await longPress(p, '#tank-quick .quick-btn >> nth=1');
      await expect(p.locator('#qk-modal.open .sheet-title')).toHaveText('Change this button');
    },
  ],
  [
    'water-bottle-size',
    wp2,
    async (p) => {
      await toWater(p);
      await p.locator('#tank-bottle [data-bt="setup"]').click();
      await expect(p.locator('#bt-modal.open #bt-title')).toHaveText('My water bottle');
    },
  ],
  [
    'water-bottle-open',
    bottle,
    async (p) => {
      await toWater(p);
      await p.locator('#tank-bottle').scrollIntoViewIfNeeded();
    },
  ],
  [
    'water-bottle-finish',
    bottle,
    async (p) => {
      await toWater(p);
      await p.locator('#tank-bottle [data-bt="finish"]').click();
      await expect(p.locator('#bt-modal.open #bt-title')).toHaveText('Finish bottle');
    },
  ],
  [
    'water-signal-sheet',
    wp2,
    async (p) => {
      await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
      await p.locator('.tab[data-tab="add"]').click();
      await p.locator('#qa-sig').click();
      await expect(p.locator('#ts-modal.open #ts-title')).toHaveText('Track signal');
      await p.locator('#ts-body [data-ts="urine"][data-v="4"]').click();
      await p.locator('#ts-body [data-ts="thirst"][data-v="1"]').click();
    },
  ],
  [
    'water-signal-saved',
    wp2,
    async (p) => {
      await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
      await p.locator('.tab[data-tab="add"]').click();
      await p.locator('#qa-sig').click();
      await p.locator('#ts-body [data-ts="urine"][data-v="4"]').click();
      await p.locator('#ts-bar .ts-save').click();
      await expect(p.locator('#ts-body .ts-done')).toBeVisible();
    },
  ],
];

for (const [name, make, act] of states) {
  for (const which of ['old', 'new'] as const) {
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      await shoot(page, which, name, make(), act);
    });
  }
}
