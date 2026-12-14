import { expect, test, type Page } from '@playwright/test';
import { toSettings } from './helpers';
import { THEMES } from '../../src/lib/settings/theme';
import { hasOld, shoot } from './parity';
import { seed } from './seed-todos-history';

// Old and new, same seed (the parity-home one), same clock, same selectors, in each theme:
// Home top, the Water view, History top, the Settings page and the + quick sheet.
// Both apps read the theme at boot from localStorage `daily_log_theme_v1` as a plain string
// (old index.html ~5846: `localStorage.getItem(KEY) || 'forest'`, then body.theme-volcano / body.theme-himalaya).
const THEME_KEY = 'daily_log_theme_v1';

const tabbar = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
};
const toTop = async (p: Page) => {
  await p.evaluate('window.scrollTo(0, 0)');
};
const home = async (p: Page) => {
  await expect(p.locator('#hx .hx-hero')).toBeVisible({ timeout: 15000 });
};

const screens: [string, (p: Page) => Promise<void>][] = [
  [
    'home-top',
    async (p) => {
      await home(p);
      await toTop(p);
    },
  ],
  [
    'water',
    async (p) => {
      await home(p);
      await p.locator('.tab[data-tab="water"]').click();
      await expect(p.locator('#hx-wtitle')).toBeVisible();
      await toTop(p);
    },
  ],
  [
    'history-top',
    async (p) => {
      await tabbar(p);
      await p.locator('#tabbar .tab[data-tab="history"]').click();
      await expect(p.locator('#history-screen #p5-cal')).toBeVisible({ timeout: 15000 });
    },
  ],
  [
    'settings',
    async (p) => {
      await tabbar(p);
      await toSettings(p);
      await expect(p.locator('#settings-modal')).toHaveClass(/\bopen\b/);
    },
  ],
  [
    'quick-sheet',
    async (p) => {
      await tabbar(p);
      await p.locator('.tab[data-tab="add"]').click();
      await expect(p.locator('#qa-modal.open .qa-sheet')).toBeVisible();
    },
  ],
];

for (const theme of THEMES) {
  for (const [screen, act] of screens) {
    for (const which of ['old', 'new'] as const) {
      test(`parity: theme ${theme} ${screen} (${which})`, async ({ page }) => {
        test.skip(which === 'old' && !hasOld, 'old app not fetched');
        await shoot(
          page,
          which,
          `theme-${theme}-${screen}`,
          { ...seed(), extra: { [THEME_KEY]: theme } },
          async (p) => {
            // the theme really is on (forest = neither class)
            const body = p.locator('body');
            if (theme === 'volcano') await expect(body).toHaveClass(/\btheme-volcano\b/);
            else if (theme === 'himalaya') await expect(body).toHaveClass(/\btheme-himalaya\b/);
            else {
              await expect(body).not.toHaveClass(/\btheme-volcano\b/);
              await expect(body).not.toHaveClass(/\btheme-himalaya\b/);
            }
            await act(p);
          },
        );
      });
    }
  }
}
