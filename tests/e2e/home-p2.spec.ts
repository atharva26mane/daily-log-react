/// <reference lib="dom" />
// (DOM types for the functions that run in the page, inside page.evaluate.)
// Home built from the design kit: port of the old app's tests/home-p2-tests.js and the parts of
// tests/home-next-tests.js that PR #15 changed (old repo, index.html at 87fa6e1). New app only; same seed and clock
// as the old tests (Fri 11 Dec 2026, 10:18). The pure rules are in tests/unit/home-p2.test.ts.
import { expect, test, type Page } from '@playwright/test';
import { openAdvanced, toSettings } from './helpers';
import { ent, openP2, P2_DAY, p2Data, p2Settings, todo } from './seed-p2';

async function open(page: Page, o: Parameters<typeof openP2>[1] = {}) {
  await openP2(page, o);
  await expect(page.locator('#hx .hx-hero')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#auth-gate')).toHaveCount(0, { timeout: 15000 });
}
const water = (page: Page) =>
  page.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem('daily_log_data_v1') || '{}')[k] || [];
    return d
      .filter((e: { cat: string }) => e.cat === 'water')
      .reduce(
        (a: number, e: { text: string }) => a + +((String(e.text).match(/(\d+)\s*ml/) || [0, 0])[1] as string),
        0,
      );
  }, P2_DAY);
const todoIds = (page: Page) =>
  page.evaluate(() =>
    (JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}').todos || []).map((t: { id: string }) => t.id),
  );
const todoDone = (page: Page, id: string) =>
  page.evaluate(
    (i) =>
      !!(JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}').todos || []).find(
        (t: { id: string; done?: boolean }) => t.id === i && t.done,
      ),
    id,
  );

test('Home shows scene card, Today strip, week, next up, to-dos, friends and Customise, in that order; the rest is off Home', async ({
  page,
}) => {
  await open(page);
  const tops = [];
  for (const s of ['.hx-hero', '#hx-today', '.hx-week-card', '#hx-next', '#hx-todos', '#hx-friends', '#hx-customise']) {
    await expect(page.locator(s)).toBeVisible();
    tops.push((await page.locator(s).boundingBox())!.y);
  }
  for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeGreaterThan(tops[i - 1]);
  for (const s of [
    '#morning',
    '#main-screen .actions',
    '#cards-container',
    '#todo-strip',
    '#plan-strip',
    '#sn-strip',
    '#fr-strip',
    '#today-bottom-bar',
    '#todo-today',
  ])
    await expect(page.locator(s)).toBeHidden();
  const text = await page.locator('#main-screen').innerText();
  expect(text).not.toMatch(/Add to another category|A fresh day|Talk to AI/);
  // exactly one filled button
  await expect(page.locator('#main-screen .ds-btn--primary:visible, #main-screen .btn-primary:visible')).toHaveCount(1);
  // nothing on Home or the tab bar is cut off with an ellipsis
  const ell = await page.evaluate(
    () =>
      Array.from(document.querySelectorAll('#hx *, #hx-friends *, #tabbar *')).filter((e) => {
        const r = e.getBoundingClientRect();
        return r.height > 0 && getComputedStyle(e).textOverflow === 'ellipsis';
      }).length,
  );
  expect(ell).toBe(0);
  // kit parts: week strip of 7 with today picked, swipe rows with ticks, cards
  await expect(page.locator('#hx-week .ds-day')).toHaveCount(7);
  await expect(page.locator('#hx-week .ds-day.is-today')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#hx-todos .ds-swipe .ds-tick')).toHaveCount(4);
  await expect(page.locator('#hx-next')).toHaveClass(/\bds-card\b/);
  await expect(page.locator('#hx-friends')).toHaveClass(/\bds-card\b/);
});

test('greeting, overdue to-do and next up (home-next tests, sentence case)', async ({ page }) => {
  await open(page);
  await expect(page.locator('#hx .hx-hi')).toHaveText('Good morning');
  await expect(page.locator('#hx .hx-lab').first()).toHaveText('Proverb of the day');
  await expect(page.locator('#hx-proverb')).not.toBeEmpty();
  const late = page.locator('#hx-todos .ds-swipe.is-late');
  await expect(late).toHaveCount(1);
  await expect(late).toContainText('Pay electricity bill');
  await expect(late).toContainText('Overdue, was due at 9:00 am');
  await expect(page.locator('#hx-next .hx-what')).toHaveText(/^(Drink \d+ ml|Call the bank)$/);
  for (const t of ['Call the bank', 'Gym bag ready', 'Buy socks'])
    await expect(page.locator('#hx-todos')).toContainText(t);
  // the overdue one ticked in the list is done, not overdue
  await page.locator('#hx-todos .ds-swipe.is-late[data-id="t3"] .ds-tick').click();
  await expect.poll(() => todoDone(page, 't3')).toBe(true);
  await expect(page.locator('#hx-todos .ds-swipe[data-id="t3"]')).toHaveClass(/is-done/);
  await expect(page.locator('#hx-todos .ds-swipe[data-id="t3"]')).not.toHaveClass(/is-late/);
  await page.locator('#hx-todos .ds-swipe[data-id="t2"] .td-check').click();
  await expect.poll(() => todoDone(page, 't2')).toBe(true);
});

test('greeting at 19:05 is "Good evening"', async ({ page }) => {
  await open(page, { when: new Date(2026, 11, 11, 19, 5) });
  await expect(page.locator('#hx .hx-hi')).toHaveText('Good evening');
});

test('no water plan and nothing drunk yet: the first glass, Drank it logs it, then the to-do', async ({ page }) => {
  await open(page, {
    settings: p2Settings({ wp2: { on: false }, todos: [todo('a', 'call the bank', '15:00')] }),
    data: { [P2_DAY]: [] },
    when: new Date(2026, 11, 11, 8, 5),
  });
  await expect(page.locator('#hx-next .hx-what')).toHaveText(/^Drink \d+ ml$/);
  await expect(page.locator('#hx-next .ds-row-sub')).toHaveText(/first glass/i);
  await expect(page.locator('#hx-next .ds-btn--primary')).toContainText('Drank it');
  const before = await water(page);
  await page.locator('#hx-next [data-hx="log"]').click();
  await expect.poll(() => water(page)).toBeGreaterThan(before);
  await expect(page.locator('#hx-next .hx-what')).toHaveText('call the bank');
});

test("nothing planned but today's goal not met: a glass of water, not All set", async ({ page }) => {
  await open(page, {
    settings: p2Settings({ wp2: { on: false }, todos: [] }),
    data: { [P2_DAY]: [ent('water', 'water 500ml', '08:00')] },
    when: new Date(2026, 11, 11, 15, 0),
  });
  await expect(page.locator('#hx-next .hx-what')).toHaveText(/^Drink \d+ ml$/);
});

test('a to-do as next up: its time and how long until it; Mark done; then All set', async ({ page }) => {
  await open(page, {
    settings: p2Settings({ wp2: { on: false }, todos: [todo('a', 'call the bank', '11:00')] }),
    data: { [P2_DAY]: [ent('water', 'water 2500ml', '08:00')] },
  });
  await expect(page.locator('#hx-next .hx-what')).toHaveText('call the bank');
  await expect(page.locator('#hx-next .hx-when')).toHaveText('11:00 am, in 42 min');
  await page.locator('#hx-next [data-hx="done"]').click();
  await expect.poll(() => todoDone(page, 'a')).toBe(true);
  await expect(page.locator('#hx-next')).toContainText('All set');
  await expect(page.locator('#hx-next')).not.toHaveClass(/hx-out/);
});

test('copy buttons: hidden by default, Settings > Advanced > Show copy buttons shows them (same key)', async ({
  page,
}) => {
  await open(page);
  await expect(page.locator('#copy-today-btn')).toBeHidden();
  await toSettings(page);
  await openAdvanced(page);
  const sw = page.locator('#set-copy-sw');
  await expect(sw).not.toBeChecked();
  const group = page.locator('.ds-group', { has: sw });
  await expect(group.locator('.ds-group-title')).toHaveText('Advanced');
  await expect(group.locator('.ds-set-row', { has: sw }).locator('.ds-set-label')).toContainText('Show copy buttons');
  await sw.dispatchEvent('click');
  await expect(sw).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('daily_log_copybtn_v1'))).toBe('on');
  await page.locator('#tabbar [data-tab="home"]').click();
  await expect(page.locator('#copy-today-btn')).toBeVisible();
  await expect(page.locator('#copy-3days-btn')).toBeVisible();
});

test('week strip: tapping Wed 9 opens History on that day', async ({ page }) => {
  await open(page);
  await page.locator('#hx-week .ds-day[data-key="2026-12-09"]').click();
  await expect(page.locator('#history-screen')).toBeVisible();
  await expect(page.locator('#tabbar .tab.on')).toHaveAttribute('data-tab', 'history');
  await expect(page.locator('#p5-day')).toBeVisible();
  await expect(page.locator('#p5-day .ds-h3')).toContainText('9');
  await expect(page.locator('#p5-day .hist-sub')).toContainText('1500 ml');
});

test('swipe rows: Delete key deletes with Undo, Undo brings it back, Enter edits in the sheet', async ({ page }) => {
  await open(page);
  const front = (id: string) => page.locator(`#hx-todos .ds-swipe[data-id="${id}"] .ds-swipe-front`);
  await front('t4').focus();
  await page.keyboard.press('Delete');
  await expect.poll(() => todoIds(page)).not.toContain('t4');
  await expect(page.locator('.ds-toast')).toContainText('To-do deleted');
  await expect(page.locator('.ds-toast')).toContainText('Undo');
  await expect(page.locator('#hx-todos .ds-swipe[data-id="t4"]')).toHaveCount(0);
  await page.locator('.ds-toast .ds-toast-act').click();
  await expect.poll(() => todoIds(page)).toContain('t4');
  await expect(page.locator('#hx-todos .ds-swipe[data-id="t4"]')).toBeVisible();
  await front('t1').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#todo-modal')).toHaveClass(/\bopen\b/);
});

test('a real finger swipe to the left deletes a to-do row', async ({ page }) => {
  await open(page);
  const f = page.locator('#hx-todos .ds-swipe[data-id="t2"] .ds-swipe-front');
  // centred, so the press is not on the tab bar that sits over the bottom of the page
  await f.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  const b = (await f.boundingBox())!;
  const x = b.x + b.width * 0.7;
  const y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x - i * 22, y);
  await page.mouse.up();
  await expect.poll(() => todoIds(page)).not.toContain('t2');
});

test('morning line: hidden until the welcome is answered; the welcome card slot is there', async ({ page }) => {
  await open(page, { settings: p2Settings({ welcome: {} }) });
  await expect(page.locator('#hx-morning')).toBeHidden();
  await expect(page.locator('#hx-welcome-card')).toBeAttached();
});

test('morning line: once answered, its one line, between the week and next up', async ({ page }) => {
  const d = p2Data();
  d[P2_DAY].push(
    ent('sleep', 'slept 23:10, woke 06:40 (7.5h, quality 4/5)', '06:40', {
      sleep: { bed: '23:10', wake: '06:40', hours: 7.5, quality: 4, skipped: false, src: 'welcome' },
    }),
  );
  await open(page, { data: d });
  const line = page.locator('#hx-morning');
  await expect(line).toBeVisible();
  await expect(line).toHaveText(/up at 6:40/);
  const t = async (s: string) => (await page.locator(s).boundingBox())!.y;
  expect(await t('#hx-morning')).toBeGreaterThan(await t('.hx-week-card'));
  expect(await t('#hx-morning')).toBeLessThan(await t('#hx-next'));
});

test('check-in: an open one shows as a card on Home and opens the swipe cards', async ({ page }) => {
  await open(page, { ls: { dl_wp2_ci_skip: '' }, when: new Date(2026, 11, 11, 12, 20) });
  // the check-in may open by itself at its time; close it to see the card
  await page.waitForTimeout(600);
  if (
    await page
      .locator('#ck .ck-later')
      .isVisible()
      .catch(() => false)
  ) {
    await page.locator('#ck .ck-later').click();
    await expect(page.locator('#ck')).toHaveCount(0, { timeout: 5000 });
  }
  const card = page.locator('#hx-checkin [data-hx="checkin"]');
  await expect(card).toContainText('Before lunch');
  await card.click();
  await expect(page.locator('#ck .ck-card').first()).toBeVisible();
});

test('the pour hint is a kit toast above the tab bar, shown once', async ({ page }) => {
  await open(page, { ls: { daily_log_tip_pour: '' } });
  const t = page.locator('.ds-toasts .ds-toast');
  await expect(t).toContainText('drag up to pour', { timeout: 10000 });
  const tb = (await t.boundingBox())!;
  const bar = (await page.locator('#tabbar .ds-tabbar-in').boundingBox())!;
  expect(tb.y + tb.height).toBeLessThanOrEqual(bar.y + 1);
  await expect(page.locator('#toast')).not.toHaveClass(/\bshow\b/);
  expect(await page.evaluate(() => localStorage.getItem('daily_log_tip_pour'))).toBe('1');
});

test('one tab bar, the same on Home, Water, History and More, the right tab lit', async ({ page }) => {
  await open(page);
  const look = () =>
    page.evaluate(() => {
      const i = document.querySelector('#tabbar .ds-tabbar-in') as HTMLElement;
      const r = i.getBoundingClientRect();
      return {
        bg: getComputedStyle(i).backgroundColor,
        h: Math.round(r.height),
        w: Math.round(r.width),
        lit: (document.querySelector('#tabbar .tab.on') as HTMLElement | null)?.dataset.tab,
      };
    });
  const home = await look();
  expect(home.lit).toBe('home');
  for (const n of ['water', 'history', 'more']) {
    await page.locator(`#tabbar [data-tab="${n}"]`).click();
    await expect(page.locator('#tabbar .tab.on')).toHaveAttribute('data-tab', n);
    const l = await look();
    expect({ bg: l.bg, h: l.h, w: l.w }).toEqual({ bg: home.bg, h: home.h, w: home.w });
  }
});

for (const th of ['forest', 'volcano', 'himalaya'])
  for (const mode of ['light', 'dark'])
    test(`${th} ${mode}: Home follows the theme and mode, readable, no sideways scroll`, async ({ page }) => {
      const errs: string[] = [];
      page.on('pageerror', (e) => errs.push(String(e)));
      await open(page, { theme: th, mode });
      const r = await page.evaluate(() => {
        const lum = (c: string) => {
          const m = (c.match(/\d+(\.\d+)?/g) || ['0', '0', '0']).map(Number);
          return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
        };
        const card = getComputedStyle(document.getElementById('hx-next')!);
        const h = document.documentElement;
        return {
          theme: h.dataset.theme,
          mode: h.dataset.mode,
          page: lum(getComputedStyle(document.body).backgroundColor),
          text: lum(card.color),
          hs: h.scrollWidth > innerWidth,
        };
      });
      expect(r.theme).toBe(th);
      expect(r.mode).toBe(mode);
      if (mode === 'dark') {
        expect(r.page).toBeLessThan(0.25);
        expect(r.text).toBeGreaterThan(0.7);
      } else {
        expect(r.page).toBeGreaterThan(0.75);
        expect(r.text).toBeLessThan(0.35);
      }
      expect(r.hs).toBe(false);
      expect(errs).toEqual([]);
    });

test('light is the default mode; changing the app theme changes the kit theme', async ({ page }) => {
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  await page.evaluate(() => document.body.classList.add('theme-volcano'));
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'volcano');
});

test.describe('320 px', () => {
  test.use({ viewport: { width: 320, height: 844 } });
  test('no sideways scroll, every week day is still 44 px wide', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const ws = await page.locator('#hx-week .ds-day').evaluateAll((d) => d.map((x) => x.getBoundingClientRect().width));
    for (const w of ws) expect(w).toBeGreaterThanOrEqual(44);
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('ticking a to-do fades, nothing moves', async ({ page }) => {
    await open(page);
    await page.locator('#hx-todos .ds-swipe[data-id="t1"] .ds-tick').click();
    await page.waitForTimeout(80);
    const moved = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#hx-todos .ds-tick')).some((t) =>
        t
          .getAnimations()
          .some((a) =>
            ((a.effect as KeyframeEffect | null)?.getKeyframes() || []).some(
              (k) => k.transform && k.transform !== 'none',
            ),
          ),
      ),
    );
    expect(moved).toBe(false);
  });
});

test('Home renders under the sign-in cover; the cover lifts onto a ready Home', async ({ page }) => {
  await openP2(page);
  // the page is in the DOM while the cover is up (or already gone on a fast start)
  await expect(page.locator('#hx .hx-hero')).toBeAttached({ timeout: 15000 });
  await expect(page.locator('#auth-gate')).toHaveCount(0, { timeout: 15000 });
  await expect(page.locator('#hx-todos .ds-swipe')).toHaveCount(4);
});

test('Today strip opens Water, to-dos and sleep; Customise Home hides and moves cards and saves them', async ({
  page,
}) => {
  await open(page);
  await expect(page.locator('#hx-ts-water .hx-ts-l')).toHaveText('of water goal');
  await expect(page.locator('#hx-ts-todos .hx-ts-l')).toHaveText('to-dos done');
  for (const id of ['#hx-ts-water', '#hx-ts-todos', '#hx-ts-sleep']) {
    const b = (await page.locator(id).boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  await page.locator('#hx-ts-water').click();
  await expect(page.locator('body')).toHaveClass(/hx-water/);
  await page.locator('.tab[data-tab="home"]').click();
  await expect(page.locator('#hx-today')).toBeVisible();

  await page.locator('#hx-customise').click();
  await expect(page.locator('#hx-custom-sheet')).toBeVisible();
  await page.locator('#hc-list .hc-row[data-card="friends"] .ds-switch').click();
  await page.locator('#hc-list .hc-row[data-card="next"] .hc-up').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}').homeLayout);
  expect(saved.hidden).toEqual(['friends']);
  expect(saved.order.slice(0, 4)).toEqual(['today', 'week', 'next', 'sleep']);
  await page.keyboard.press('Escape');
  await expect(page.locator('#hx-friends')).toHaveCount(0);
  const yNext = (await page.locator('#hx-next').boundingBox())!.y;
  const yWeek = (await page.locator('.hx-week-card').boundingBox())!.y;
  expect(yNext).toBeGreaterThan(yWeek);
  // Friends is still one tap away in More
  await page.locator('.tab[data-tab="more"]').click();
  await expect(page.locator('#more-friends')).toBeVisible();
});
