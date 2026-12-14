import { expect, test, type Page } from '@playwright/test';
import { openPlanTimes, openSignedIn, toSettings } from './helpers';
import { LOCK_KEY, lockValue } from './seed-lock';
import { seed } from './seed-settings';

// Phone-size pictures (390 x 844) of Settings, Reminders and the lock, for the owner to look at.
// Not a test of the app: it only runs when R4_SHOTS_DIR is set, so CI skips it.
//   R4_SHOTS_DIR=/some/dir R4_BASE=http://localhost:4173/ R4_TAG=after npx playwright test R4-settings-shots
// Every step uses ids that both the old and the new markup have, so the same spec shoots before and after.
const DIR = process.env.R4_SHOTS_DIR || '';
const BASE = process.env.R4_BASE || 'http://localhost:4173/';
const TAG = process.env.R4_TAG || 'after';
const NOW = new Date('2026-12-12T10:18:00');

const COMBOS: [string, string, string][] = [
  ['forest-light', 'forest', 'light'],
  ['volcano-dark', 'volcano', 'dark'],
  ['himalaya-light', 'himalaya', 'light'],
];

const openSettings = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await toSettings(p);
  await expect(p.locator('#settings-modal')).toHaveClass(/\bopen\b/);
};
const via = (row: string, modal: string) => async (p: Page) => {
  await openSettings(p);
  await p.locator(row).click();
  await expect(p.locator(modal)).toHaveClass(/\bopen\b/);
};
const scrollTo = (sel: string) => async (p: Page) => {
  await openSettings(p);
  if (sel.startsWith('#wp2-')) await openPlanTimes(p);
  await p.locator(sel).scrollIntoViewIfNeeded();
};
const pad = async (p: Page, pin: string) => {
  for (const k of pin) await p.locator(`#lk-pad [data-k="${k}"]`).click();
};

type Step = (p: Page) => Promise<void>;
const SCREENS: [string, Step, Record<string, unknown>?, Record<string, string>?][] = [
  ['settings-top', openSettings],
  ['settings-water', scrollTo('#wp2-bed')],
  ['settings-app', scrollTo('#set-fb-row')],
  ['settings-bottom', scrollTo('#set-fb-row')],
  [
    'settings-signout-armed',
    async (p) => {
      await openSettings(p);
      await p.locator('#set-signout-row').click();
    },
  ],
  ['theme-sheet', via('#set-theme-row', '#theme-modal')],
  ['backup-sheet', via('#set-backup-row', '#backup-modal')],
  ['ai-settings-sheet', via('#set-ai-row', '#ai-modal')],
  ['categories-sheet', via('#set-cats-row', '#cats-modal')],
  ['reminders-sheet', via('#set-rem-row', '#rem-modal')],
  [
    'reminders-edit',
    async (p) => {
      await via('#set-rem-row', '#rem-modal')(p);
      await p.locator('#rem-list [data-id="r1"]').click();
      await expect(p.locator('#re-label')).toBeVisible();
      await p.locator('#rem-list').scrollIntoViewIfNeeded();
    },
  ],
  [
    'reminders-add',
    async (p) => {
      await via('#set-rem-row', '#rem-modal')(p);
      await p.locator('#rem-label').fill('Call mum');
      await p.locator('#rem-days [data-d="6"]').click();
      await p.locator('#rem-days [data-d="0"]').click();
      await p.locator('#rem-days').scrollIntoViewIfNeeded();
    },
  ],
  ['lock-sheet-off', via('#set-lock-row', '#lock-modal')],
  [
    'lock-set-pin',
    async (p) => {
      await via('#set-lock-row', '#lock-modal')(p);
      await p.locator('#lk-sw').locator('xpath=ancestor::label[1]').click();
      await expect(p.locator('#lk-title')).toHaveText('Choose a 4-digit PIN');
      await pad(p, '12');
    },
  ],
  [
    'lock-screen',
    async (p) => {
      await expect(p.locator('#lock-screen')).toBeVisible({ timeout: 15000 });
      await expect(p.locator('#lk-title')).toHaveText('Enter your PIN');
    },
    undefined,
    { [LOCK_KEY]: lockValue() },
  ],
  [
    'lock-wrong',
    async (p) => {
      await expect(p.locator('#lock-screen')).toBeVisible({ timeout: 15000 });
      await pad(p, '1111');
      await expect(p.locator('#lk-msg')).toHaveText('Wrong PIN. 4 tries left before a wait.', { timeout: 10000 });
    },
    undefined,
    { [LOCK_KEY]: lockValue() },
  ],
];

for (const [cname, theme, mode] of COMBOS) {
  for (const [name, act, extra, keys] of SCREENS) {
    test(`shot ${name} ${cname}`, async ({ page }) => {
      test.skip(!DIR, 'R4_SHOTS_DIR not set');
      await page.clock.setFixedTime(NOW);
      const s = seed(extra);
      await openSignedIn(
        page,
        {
          data: s.data,
          settings: s.settings,
          extra: { daily_log_theme_v1: theme, daily_log_ds_v1: JSON.stringify({ mode }), ...(keys || {}) },
        },
        BASE,
      );
      await act(page);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${DIR}/${TAG}-${name}-${cname}.png` });
    });
  }
}
