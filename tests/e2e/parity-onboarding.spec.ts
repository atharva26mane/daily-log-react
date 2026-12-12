import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seedFirstRun } from './seed-plans';

// Old and new, same first-run seed (nothing logged, never onboarded): both open the questionnaire by themselves
// after sign-in. Same selectors on both (#onb, #onb-next, data-g / data-a ...).
const waitOpen = async (p: Page) => {
  await expect(p.locator('#onb')).toBeVisible({ timeout: 15000 });
  await expect(p.locator('#onb-body .onb-h')).toBeVisible();
};
const next = async (p: Page, n = 1) => {
  for (let i = 0; i < n; i++) {
    await p.locator('#onb-next').click();
    await p.waitForTimeout(150);
  }
};
const toGoals = async (p: Page) => {
  await waitOpen(p);
  await p.locator('#o-name').fill('Atharva');
  await next(p);
  await p.locator('[data-g="water"]').click();
  await p.locator('[data-g="gain"]').click();
};

const states: [string, (p: Page) => Promise<void>][] = [
  ['onb-welcome', waitOpen],
  ['onb-goals', toGoals],
  [
    'onb-rank',
    async (p) => {
      await toGoals(p);
      await next(p);
    },
  ],
  [
    'onb-body',
    async (p) => {
      await toGoals(p);
      await next(p, 2);
      await p.locator('#o-w').fill('80');
    },
  ],
  [
    'onb-activity',
    async (p) => {
      await toGoals(p);
      await next(p, 3);
      await p.locator('[data-a="active"]').click();
    },
  ],
  [
    'onb-rhythm',
    async (p) => {
      await toGoals(p);
      await next(p, 4);
    },
  ],
  [
    'onb-extra',
    async (p) => {
      await toGoals(p);
      await next(p, 5);
    },
  ],
  [
    'onb-plan',
    async (p) => {
      await toGoals(p);
      await next(p, 6);
      await expect(p.locator('#p-wv')).toBeVisible();
    },
  ],
  [
    'onb-after-finish',
    async (p) => {
      await toGoals(p);
      await next(p, 7);
      await expect(p.locator('#onb')).toBeHidden();
    },
  ],
];

for (const [name, act] of states) {
  for (const which of ['old', 'new'] as const) {
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      await shoot(page, which, name, seedFirstRun(), act);
    });
  }
}
