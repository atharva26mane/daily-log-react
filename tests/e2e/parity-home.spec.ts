import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seed, seedData, seedSettings, TODAY } from './seed-todos-history';

// Old and new, same seed, same clock (Sat 12 Dec 2026, 10:18), same selectors (the ids are kept):
// the Home view of the today page (hero, next up, cards, friends), an empty day, the Water view and a past day.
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
      await p.locator('#hx .hx-next').scrollIntoViewIfNeeded();
    },
  ],
  [
    'home-cards',
    seed,
    async (p) => {
      await home(p);
      await p.locator('#cards-container').scrollIntoViewIfNeeded();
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
      await p.locator('#cards-container .empty-state').scrollIntoViewIfNeeded();
    },
  ],
  [
    'home-morning-card',
    emptyToday,
    async (p) => {
      await home(p);
      await p.locator('#morning').scrollIntoViewIfNeeded();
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
