import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seed } from './seed-todos-history';
import { histSheet, openWeek } from './helpers';

// Old and new, same seed, same clock, same selectors: the History tab and its parts, and the weekly summary sheet.
const openHistory = async (p: Page) => {
  await p.locator('#tabbar .tab[data-tab="history"]').click();
  await expect(p.locator('#history-screen #p5-cal')).toBeVisible({ timeout: 15000 });
};

const states: [string, (p: Page) => Promise<void>][] = [
  ['history-top', openHistory],
  [
    'history-forest-scrolled',
    async (p) => {
      await openHistory(p);
      await p.evaluate('window.scrollTo(0, 120)');
      await p.waitForTimeout(300);
    },
  ],
  [
    'history-day-selected',
    async (p) => {
      await openHistory(p);
      await p.locator('#p5-cal [data-k="2026-12-10"]').click();
      await p.locator('#p5-day').scrollIntoViewIfNeeded();
    },
  ],
  [
    'history-prev-month',
    async (p) => {
      await openHistory(p);
      await p.locator('#p5-cal [data-nav="-1"]').click();
      await p.waitForTimeout(300);
    },
  ],
  [
    'history-search',
    async (p) => {
      await openHistory(p);
      await histSheet(p, 'search');
      await p.locator('#p5-q').fill('banana');
      await p.locator('#p5-q').blur();
      await p.waitForTimeout(300);
      await p.locator('#p5-search').scrollIntoViewIfNeeded();
    },
  ],
  [
    'history-search-category',
    async (p) => {
      await openHistory(p);
      await histSheet(p, 'search');
      await p.locator('#p5-cat').selectOption('weight');
      await p.locator('#p5-search').scrollIntoViewIfNeeded();
    },
  ],
  [
    'history-best-worst',
    async (p) => {
      await openHistory(p);
      await histSheet(p, 'bw');
      await p.locator('#p5-bwcard').getByText('Last month', { exact: true }).click();
      await p.locator('#p5-bwcard').scrollIntoViewIfNeeded();
    },
  ],
  [
    'history-all-days',
    async (p) => {
      await openHistory(p);
      await histSheet(p, 'all');
      await p.locator('#p5-all').scrollIntoViewIfNeeded();
    },
  ],
  [
    'history-old-day-view-only',
    async (p) => {
      await openHistory(p);
      await p.locator('#p5-cal [data-nav="-1"]').click();
      await p.locator('#p5-cal [data-k="2026-11-02"]').click();
      await p.locator('#p5-day').scrollIntoViewIfNeeded();
    },
  ],
  [
    'history-weekly-sheet',
    async (p) => {
      await openHistory(p);
      await openWeek(p);
      await expect(p.locator('#wk-modal.open')).toBeVisible();
    },
  ],
  [
    'history-weekly-sheet-last-week',
    async (p) => {
      await openHistory(p);
      await openWeek(p);
      await p.locator('#wk-modal').getByText('Last week', { exact: true }).click();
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
