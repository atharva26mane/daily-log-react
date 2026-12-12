import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seed, seedData, seedSettings, TODAY } from './seed-todos-history';

// Old and new, same seed, same clock (Sat 12 Dec 2026, 10:18), same selectors (the ids are kept):
// the Home view of the today page (built from the design kit since the old app's PR #15: scene card, week strip,
// next up, today's to-dos, friends), an empty day, the Water view and a past day (which still shows the entry cards).
const home = async (p: Page) => {
  await expect(p.locator('#hx .hx-hero')).toBeVisible({ timeout: 15000 });
};
const toTop = async (p: Page) => {
  await p.evaluate('window.scrollTo(0, 0)');
};

function emptyToday() {
  const d = seedData();
  delete d[TODAY];
  return { data: d, settings: seedSettings({ todos: [], todoDaily: [] }) };
}

const states: [string, () => ReturnType<typeof seed>, (p: Page) => Promise<void>][] = [
  [
    'home-top',
    seed,
    async (p) => {
      await home(p);
      await toTop(p);
    },
  ],
  [
    'home-next-up',
    seed,
    async (p) => {
      await home(p);
      await p.locator('#hx-next').scrollIntoViewIfNeeded();
    },
  ],
  [
    'home-todos',
    seed,
    async (p) => {
      await home(p);
      await p.locator('#hx-todos').scrollIntoViewIfNeeded();
    },
  ],
  [
    'home-friends',
    seed,
    async (p) => {
      await home(p);
      await p.locator('#hx-friends').scrollIntoViewIfNeeded();
    },
  ],
  [
    'home-empty-day',
    emptyToday,
    async (p) => {
      await home(p);
      // nothing logged yet: next up is the first glass of the day
      await expect(p.locator('#hx-next .hx-what')).toHaveText(/^Drink \d+ ml$/);
      await p.locator('#hx-next').scrollIntoViewIfNeeded();
    },
  ],
  [
    'home-week',
    seed,
    async (p) => {
      await home(p);
      await p.locator('#hx-week').scrollIntoViewIfNeeded();
    },
  ],
  [
    'water-view-top',
    seed,
    async (p) => {
      await home(p);
      await p.locator('.tab[data-tab="water"]').click();
      await expect(p.locator('#hx-wtitle')).toBeVisible();
      await toTop(p);
    },
  ],
  [
    'water-view-shore',
    seed,
    async (p) => {
      await home(p);
      await p.locator('.tab[data-tab="water"]').click();
      await p.locator('#shells').scrollIntoViewIfNeeded();
    },
  ],
  [
    'past-day-top',
    seed,
    async (p) => {
      await home(p);
      await p.locator('.tab[data-tab="water"]').click();
      await p.locator('#shells .shell').nth(3).click();
      await expect(p.locator('#past-actions')).toBeVisible();
      await toTop(p);
    },
  ],
  [
    'past-day-cards',
    seed,
    async (p) => {
      await home(p);
      await p.locator('.tab[data-tab="water"]').click();
      await p.locator('#shells .shell').nth(3).click();
      await expect(p.locator('#past-actions')).toBeVisible();
      await p.locator('#cards-container').scrollIntoViewIfNeeded();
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
