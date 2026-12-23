/// <reference lib="dom" />
// (DOM types for the functions that run in the page, inside page.evaluate.)
// Port of the old repo's tests/welcome-ui-tests.js (PR #16, morning welcome screen, 25 checks), same seed and clock:
// full screen once per morning, skip, save (Home line, the wake time the water plan reads), the after-noon Home card
// that opens at the sleep step, reduced motion, and waiting while the check-in cards are open. Plus the order with
// the check-in (it waits while the welcome is open and opens after it closes, like the old app).
// The automatic pop-up is off under browser automation unless localStorage dl_welcome_test = '1' (set here).
import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';

const DAY = '2026-12-12';
const SET = {
  onboarded: 'done',
  name: 'Badshah',
  waterTarget: 2500,
  profile: { wake: '06:30', bed: '23:00', goals: [] },
  mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
  wp2: { on: true },
};

type Pg = Page & { errs: string[] };

async function open(
  page: Page,
  o: { when?: Date; reduce?: boolean; ciSkip?: boolean; ckOpen?: boolean } = {},
): Promise<Pg> {
  const pg = page as Pg;
  pg.errs = [];
  pg.on('pageerror', (x) => pg.errs.push(String(x)));
  pg.on('dialog', (d) => d.dismiss());
  if (o.reduce) await pg.emulateMedia({ reducedMotion: 'reduce' });
  await pg.clock.install({ time: o.when || new Date(2026, 11, 12, 7, 40) });
  await pg.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
  if (o.ckOpen)
    await pg.addInitScript(() => {
      // an open check-in deck (old test: document.body.classList.add('ck-open'))
      document.addEventListener('DOMContentLoaded', () => document.body.classList.add('ck-open'));
    });
  await openSignedIn(pg, {
    data: {},
    settings: SET,
    // these tests run a minute of the clock in one go: the moving shore would draw every frame of it
    extra: {
      dl_welcome_test: '1',
      daily_log_shore_anim_v1: 'off',
      ...(o.ciSkip === false ? {} : { dl_wp2_ci_skip: DAY }),
    },
  });
  await expect(pg.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  // the sheets (and the welcome) come in right after the first screen
  await expect(pg.locator('#mw')).toBeAttached({ timeout: 15000 });
  await pg.clock.runFor(1500);
  return pg;
}
const shown = (pg: Page) =>
  pg.evaluate(() => {
    const e = document.getElementById('mw');
    return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 600;
  });
const stepOn = (pg: Page) =>
  pg.evaluate(() => {
    const s = document.querySelector<HTMLElement>('#mw .mw-step.on');
    return s ? +(s.dataset.step || 0) : 0;
  });
const sleepEntry = (pg: Page) =>
  pg.evaluate((day) => {
    const d = JSON.parse(localStorage.getItem('daily_log_data_v1') || '{}');
    const e = (d[day] || []).find((x: { cat: string }) => x.cat === 'sleep');
    return e ? e.sleep : null;
  }, DAY);

test('1-2. shows in the morning, full screen, step 1 with a message; skip closes it for the day', async ({ page }) => {
  const pg = await open(page);
  await expect.poll(() => shown(pg), { message: 'opens full screen in the morning' }).toBe(true);
  expect(await stepOn(pg), 'starts at step 1').toBe(1);
  expect((await pg.locator('#mw-msg').textContent())!.trim().length, 'with a message').toBeGreaterThan(5);
  const prim = await pg.$$eval('#mw .mw-step', (ss) => ss.map((s) => s.querySelectorAll('.ds-btn--primary').length));
  expect(prim, 'one main button per step').toEqual([1, 1, 1]);
  expect(
    await pg.$eval('#mw', (e) => /\p{Extended_Pictographic}/u.test(e.textContent || '')),
    'no emojis on the screen',
  ).toBe(false);
  expect(
    await pg.$eval('#mw-skip', (e) => e.getBoundingClientRect().height),
    'skip button is 44 px or more',
  ).toBeGreaterThanOrEqual(44);
  await pg.click('#mw-skip');
  await pg.clock.runFor(500);
  expect(await shown(pg), 'skip closes it').toBe(false);
  await pg.clock.runFor(61000); // the next automatic look (every 60 s)
  expect(await shown(pg), 'does not show again after skip').toBe(false);
  expect(pg.errs, 'no page errors (skip)').toEqual([]);
});

test('3. save: quality from the shape, times, Home line, the wake time the water plan reads', async ({ page }) => {
  const pg = await open(page);
  await expect.poll(() => shown(pg)).toBe(true);
  await pg.click('.mw-step.on [data-mw-go="2"]');
  await pg.clock.runFor(400);
  expect(await stepOn(pg), 'step 2').toBe(2);
  expect(await pg.locator('#mw-mood .ds-mood-body').count(), 'step 2 shows the sleep shape').toBe(1);
  await pg.evaluate(() => {
    const i = document.querySelector<HTMLInputElement>('#mw-mood input')!;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    [3.6, 4.4].forEach((v) => {
      set.call(i, String(v));
      i.dispatchEvent(new Event('input', { bubbles: true }));
    });
    i.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(pg.locator('#mw-mood .ds-mood-label'), 'shape label follows the slider').toHaveText('Good');
  await pg.click('.mw-step.on [data-mw-go="3"]');
  await pg.clock.runFor(400);
  const d = await pg.evaluate(() => ({
    bed: (document.getElementById('mw-bed') as HTMLInputElement).value,
    wake: (document.getElementById('mw-wake') as HTMLInputElement).value,
  }));
  expect(/^\d\d:\d\d$/.test(d.bed) && /^\d\d:\d\d$/.test(d.wake), 'times are pre-filled').toBe(true);
  await pg.fill('#mw-bed', '23:30');
  await pg.fill('#mw-wake', '07:00');
  await expect(pg.locator('#mw-hrs'), 'hours update live').toHaveText('7h 30m');
  await pg.click('#mw-save');
  await pg.clock.runFor(1600);
  expect(await shown(pg), 'closes after save').toBe(false);
  const r = await sleepEntry(pg);
  expect(r, 'record saved with quality 4').toMatchObject({ quality: 4, wake: '07:00', bed: '23:30', src: 'welcome' });
  await expect(pg.locator('#hx-morning'), 'Home shows the sleep line').toBeVisible();
  const line = (await pg.locator('#hx-morning').textContent()) || '';
  expect(/Slept well/.test(line) && /up at 7:00/.test(line), line).toBe(true);
  // the water plan reads the logged wake time from this entry (src/lib/waterPlan/v2/ui.ts input(); the exact
  // minutes are checked in tests/unit/welcome-ui.test.tsx and tests/unit/welcome.test.ts)
  expect(r && r.skipped, 'water plan uses the logged wake time (a logged, not skipped, wake time)').toBe(false);
  expect(pg.errs, 'no page errors (save)').toEqual([]);
});

test('4. after noon: no full screen; the Home card opens the welcome at step 2', async ({ page }) => {
  const pg = await open(page, { when: new Date(2026, 11, 12, 14, 10) });
  await pg.clock.runFor(61000);
  expect(await shown(pg), 'no full screen after noon').toBe(false);
  const card = pg.locator('#hx-welcome-card [data-wl="card"]');
  await expect(card, 'Home card "Log last night\'s sleep" is shown').toBeVisible();
  await expect(pg.locator('#hx-welcome-card')).toContainText("Log last night's sleep");
  await card.click();
  await pg.clock.runFor(400);
  expect((await shown(pg)) && (await stepOn(pg)) === 2, 'card opens the welcome at step 2').toBe(true);
  await expect(pg.locator('#mw-back2'), 'no back to the morning message from the card').toBeHidden();
  await pg.click('.mw-step.on [data-mw-go="3"]');
  await pg.click('#mw-save');
  await pg.clock.runFor(1600);
  await expect(pg.locator('#hx-welcome-card'), 'card goes away once answered').toBeHidden();
  expect(pg.errs).toEqual([]);
});

test('5a. reduced motion: opens, steps fade with no slide', async ({ page }) => {
  const pg = await open(page, { reduce: true });
  await expect.poll(() => shown(pg), { message: 'opens with reduced motion' }).toBe(true);
  await pg.click('.mw-step.on [data-mw-go="2"]');
  const anim = await pg.$eval('#mw .mw-step.on', (e) => {
    const a = e.getAnimations()[0];
    if (!a) return 'none';
    const k = (a.effect as KeyframeEffect).getKeyframes();
    return k.map((f) => String(f.transform || '')).join('|');
  });
  expect(anim === 'none' || !/translate/.test(anim), 'reduced motion: no slide ' + anim).toBe(true);
});

test('5b. waits while the check-in cards are open', async ({ page }) => {
  const pg = await open(page, { ckOpen: true });
  expect(await shown(pg), 'waits while the check-in cards are open').toBe(false);
  // and comes once they are closed (so the wait above was the check-in, not a slow start)
  await pg.evaluate(() => document.body.classList.remove('ck-open'));
  await pg.clock.runFor(61000);
  await expect.poll(() => shown(pg)).toBe(true);
});

test('6. the check-in waits while the welcome is open, and opens when it closes', async ({ page }) => {
  const pg = await open(page, { ciSkip: false });
  await expect.poll(() => shown(pg)).toBe(true);
  await pg.clock.runFor(4000); // past the check-in's own first look (2.6 s)
  await expect(pg.locator('#ck .ck-card[data-card]'), 'no check-in over the welcome').toHaveCount(0);
  await pg.click('#mw-skip');
  await pg.clock.runFor(500); // 400 ms after the welcome closes
  await expect(pg.locator('#ck .ck-card[data-card]').first(), 'check-in opens after the welcome').toBeVisible();
  expect(pg.errs).toEqual([]);
});
