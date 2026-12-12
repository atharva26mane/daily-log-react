/// <reference lib="dom" />
// (DOM types for the functions that run in the page, inside page.evaluate.)
// Screenshots for the owner: the morning welcome (old repo PR #16; its shots are docs/ui-shots/p3b in the old repo)
// in Forest light, Volcano dark and Himalaya light at 390 x 844: each step (message, sleep, night, saved), Home with
// the sleep line after saving, and Home after noon with the "Log last night's sleep" card. Same seed and clock as the
// old shots (Sat 12 Dec 2026 7:40, empty diary, quality Good, the pre-filled 23:00 to 6:30). Saved to
// test-results/parity/ (CI copies them to the parity-shots branches). No pixel assertion.
import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';

const COMBOS = [
  ['forest', 'light'],
  ['volcano', 'dark'],
  ['himalaya', 'light'],
] as const;
const DAY = '2026-12-12';
const SET = {
  onboarded: 'done',
  name: 'Badshah',
  waterTarget: 2500,
  profile: { wake: '06:30', bed: '23:00', goals: [] },
  mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
  wp2: { on: true },
};

const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(600);
  await page.screenshot({ path: `test-results/parity/${name}.png` });
};

async function open(page: Page, theme: string, mode: string, when: Date) {
  page.on('dialog', (d) => d.dismiss());
  await page.clock.install({ time: when });
  await page.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
  await openSignedIn(page, {
    data: {},
    settings: SET,
    extra: {
      dl_welcome_test: '1',
      dl_wp2_ci_skip: DAY,
      daily_log_theme_v1: theme,
      daily_log_ds_v1: JSON.stringify({ mode }),
    },
  });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#mw')).toBeAttached({ timeout: 15000 });
  await page.clock.runFor(1500);
}

for (const [th, mode] of COMBOS) {
  const n = (s: string) => `welcome-${s}-${th}-${mode}-new`;

  test(`welcome shots: ${th} ${mode}`, async ({ page }) => {
    test.setTimeout(90_000);
    await open(page, th, mode, new Date(2026, 11, 12, 7, 40));
    await expect(page.locator('#mw')).toBeVisible({ timeout: 15000 });
    await shot(page, n('1-message'));
    await page.click('.mw-step.on [data-mw-go="2"]');
    await page.evaluate(() => {
      const i = document.querySelector<HTMLInputElement>('#mw-mood input')!;
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(i, '4');
      i.dispatchEvent(new Event('input', { bubbles: true }));
      i.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.locator('#mw-mood .ds-mood-label')).toHaveText('Good');
    await page.waitForTimeout(800); // the shape morphs to Good
    await shot(page, n('2-sleep'));
    await page.click('.mw-step.on [data-mw-go="3"]');
    await expect(page.locator('#mw-hrs')).toHaveText('7h 30m');
    await shot(page, n('3-night'));
    // hold the page clock (timers and animation frames), so the Saved step stays until its shot is taken; the
    // mood shape morphs on animation frames, so it is held only from here
    await page.clock.pauseAt(new Date(2026, 11, 12, 7, 42));
    await page.click('#mw-save');
    await expect(page.locator('#mw .mw-done.on')).toBeVisible();
    await shot(page, n('4-saved'));
    await page.clock.resume();
    await page.clock.runFor(1600);
    await expect(page.locator('#mw')).toBeHidden();
    await expect(page.locator('#hx-morning')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, n('5-home'));
  });

  test(`welcome card shots: ${th} ${mode}`, async ({ page }) => {
    test.setTimeout(90_000);
    await open(page, th, mode, new Date(2026, 11, 12, 14, 10));
    await expect(page.locator('#hx-welcome-card [data-wl="card"]')).toBeVisible({ timeout: 15000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, n('6-card'));
  });
}
