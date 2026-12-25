// The entry and care screens in the living worlds, by real taps: sign-in, first questions, morning welcome, check-in
// cards, PIN lock, reminders, alerts, medicines, habits, weight.
import { expect, test, type Page } from '@playwright/test';
import { openReminders, openSignedIn, toSettings } from '../helpers';
import { NOW, SEEDS, WORLDS } from './seed';

const TOKEN = 'sb-xapgfsajjmrtdboukjoc-auth-token';
type S = Record<string, unknown>;

async function open(
  page: Page,
  o: { world?: string; settings?: S; data?: S; extra?: Record<string, string>; at?: string } = {},
) {
  await page.clock.install({ time: new Date(o.at || NOW) });
  await openSignedIn(page, {
    data: o.data ?? SEEDS.normal.data,
    settings: { ...SEEDS.normal.settings, onboarded: 'done', alertsMigrated: true, ...o.settings },
    extra: { daily_log_look_v1: 'worlds', daily_log_theme_v1: o.world || 'forest', ...o.extra },
  });
}
const settings = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}') as Record<string, unknown>);
const dl = (page: Page, name: string, arg?: unknown) =>
  page.evaluate(
    ([n, a]) => (window as never as { __dl: { open: (n: unknown, a: unknown) => void } }).__dl.open(n, a),
    [name, arg],
  );
const ready = (page: Page) => expect(page.locator('#auth-gate')).toHaveCount(0, { timeout: 15000 });
const sideways = (page: Page, sel: string) =>
  page.locator(sel).evaluate((e) => (e as HTMLElement).scrollWidth - (e as HTMLElement).clientWidth);

for (const world of WORLDS)
  test(`sign-in covers the app fully: ${world}`, async ({ page }) => {
    await open(page, { world, extra: { [TOKEN]: '' } });
    await expect(page.locator('#auth-google')).toBeVisible({ timeout: 15000 });
    await expect(page.locator(`#auth-gate .wband[data-band="${world}"]`)).toBeVisible();
    // Home is drawn behind, but nothing of it can be seen or tapped
    await expect(page.locator('#world')).toBeAttached();
    await expect(page.locator('#world')).toBeHidden();
    await expect(page.locator('#tabbar')).toBeHidden();
    expect(await sideways(page, '#auth-gate')).toBe(0);
  });

test('signing in without internet says so and stays in the app', async ({ page, context }) => {
  await open(page, { extra: { [TOKEN]: '' } });
  await expect(page.locator('#auth-google')).toBeVisible({ timeout: 15000 });
  await context.setOffline(true);
  await expect(page.locator('#auth-offline')).toBeVisible();
  await page.locator('#auth-google').click();
  await expect(page.locator('#auth-gate')).toHaveAttribute('data-st', 'signin');
  await context.setOffline(false);
  await expect(page.locator('#auth-offline')).toHaveCount(0);
});

test('a signed-in person: the cover goes and Home is ready', async ({ page }) => {
  await open(page);
  await ready(page);
  await expect(page.locator('#world')).toBeVisible();
  await expect(page.locator('#tabbar')).toBeVisible();
});

test('first ever start: questions without emojis or capitals, no name needed', async ({ page }) => {
  await open(page, { data: {}, settings: { name: '', todos: [], onboarded: undefined }, world: 'himalaya' });
  await expect(page.locator('#onb')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.onb-h')).toHaveCount(1);
  await page.locator('#onb-next').click();
  await page.locator('[data-g="water"]').click();
  await page.locator('[data-g="sleep"]').click();
  expect(await page.locator('#onb').innerText()).not.toMatch(/\p{Extended_Pictographic}/u);
  await page.locator('#onb-next').click(); // what matters most
  await expect(page.locator('#o-rank li')).toHaveCount(2);
  for (let i = 0; i < 5; i++) await page.locator('#onb-next').click();
  await expect(page.locator('.onb-h')).toHaveText('Your plan');
  expect(await page.locator('.onb-card h4').allInnerTexts()).toEqual(['Daily water goal', "What you'll see", 'Meals']);
  await page.locator('#onb-next').click();
  await expect(page.locator('#onb')).toBeHidden();
  expect((await settings(page)).onboarded).toBe('done');
});

test('the morning welcome: face, times, saved', async ({ page }) => {
  await open(page, { world: 'monsoon', at: '2026-12-24T06:40:00+05:30', extra: { dl_welcome_test: '1' } });
  await expect(page.locator('#mw')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#mw .wband-art')).toHaveAttribute('data-part', 'dawn');
  await expect(page.locator('#mw-h1')).toContainText('Badshah');
  await page.locator('[data-step="1"] [data-mw-go="2"]').click();
  await page.locator('#mw-mood input').fill('5');
  await expect(page.locator('#mw .ds-mood-label')).toHaveText('Great');
  await page.locator('[data-step="2"] [data-mw-go="3"]').click();
  await page.locator('#mw-bed').fill('23:00');
  await page.locator('#mw-wake').fill('06:00');
  await expect(page.locator('#mw-hrs')).toHaveText('7h');
  expect(await sideways(page, '#mw')).toBe(0);
  await page.locator('#mw-save').click();
  await expect(page.locator('#mw-done-t')).toBeVisible();
  await expect(page.locator('#mw')).toBeHidden({ timeout: 5000 });
});

test('check-in cards: answer by tap, skip by swipe, later', async ({ page }) => {
  await open(page, { world: 'ocean' });
  await ready(page);
  await dl(page, 'checkin', 'wake');
  await expect(page.locator('#ck .ck-count')).toContainText('1 of');
  await page.locator('#ck .ck-face').first().click();
  await expect(page.locator('#ck .ck-count')).toContainText('2 of');
  await page.waitForTimeout(500);
  const b = (await page.locator('#ck .ck-card.live .ck-q').boundingBox())!;
  await page.mouse.move(b.x + 200, b.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 20, b.y + 14, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('#ck .ck-count')).toContainText('3 of');
  await page.locator('#ck .ck-later').click();
  await expect(page.locator('#ck')).toHaveCount(0);
});

test('PIN lock: set, locked after a restart, wrong PIN, right PIN', async ({ page }) => {
  const pad = async (pin: string) => {
    for (const k of pin) await page.locator(`#lk-pad [data-k="${k}"]`).click();
  };
  await open(page, { world: 'volcano' });
  await ready(page);
  await toSettings(page);
  await page.locator('#set-lock-row').click();
  await page.locator('#lk-sw').locator('xpath=ancestor::label[1]').click();
  await expect(page.locator('#lock-screen .wband')).toBeVisible();
  await pad('1357');
  await expect(page.locator('#lk-title')).toHaveText('Type it again');
  await pad('1357');
  await expect(page.locator('#lock-screen')).toBeHidden({ timeout: 10000 });
  await page.reload();
  await ready(page);
  await expect(page.locator('#lock-screen')).toBeVisible();
  await pad('0000');
  await expect(page.locator('#lk-msg')).toContainText('Wrong PIN', { timeout: 10000 });
  await page.screenshot({ path: 'test-results/flows-lock.png' });
  await pad('1357');
  await expect(page.locator('#lock-screen')).toBeHidden({ timeout: 10000 });
});

test('30 reminders: 8 first, all on tap, edit the alert style, a time that has passed', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const custom = Array.from({ length: 30 }, (_, i) => ({
    id: 'r' + i,
    label: 'Reminder ' + i,
    time: String(6 + (i >> 1)).padStart(2, '0') + (i % 2 ? ':30' : ':00'),
    days: [],
    on: true,
  }));
  await open(page, { settings: { reminders: { water: { on: true, mode: 'smart' }, custom } } });
  await ready(page);
  await openReminders(page);
  await expect(page.locator('#rem-list .r4-rem')).toHaveCount(8);
  await page.locator('#rem-all').click();
  await expect(page.locator('#rem-list .r4-rem')).toHaveCount(30);
  await page.locator('.r4-rem[data-id="r2"]').click();
  await expect(page.locator('#re-alert-why')).toContainText('Same as all your reminders');
  await page.locator('#re-alert [data-a="call"]').click();
  await expect(page.locator('#re-alert-why')).toContainText('Reject');
  await page.locator('#re-alert [data-a="normal"]').click();
  await page.locator('[data-save="r2"]').click();
  await expect(page.locator('.r4-rem[data-id="r2"] [data-style]')).toHaveText('· Normal');
  // 9:00 has passed (it is 2:30 pm)
  await expect(page.locator('#rem-first')).toHaveText('That time has passed today, so it starts tomorrow.');
  await page.locator('#rem-time').fill('15:00');
  await expect(page.locator('#rem-first')).toHaveText('First one: in 30 min.');
  // the seven day buttons fit their card
  const over = await page.locator('#rem-days').evaluate((e) => {
    const card = e.closest('.ds-group-body')!.getBoundingClientRect();
    const last = e.lastElementChild!.getBoundingClientRect();
    return { out: last.right > card.right, wide: last.width >= 44 };
  });
  expect(over).toEqual({ out: false, wide: true });
  await page.locator('#rem-label').fill('Water the plants');
  await page.locator('#rem-add').click();
  await expect(page.locator('#rem-all')).toBeVisible();
  await expect(page.locator('#rem-list')).toContainText('Water the plants');
  expect(await sideways(page, '#rem-modal .sheet')).toBe(0);
});

test('reminder choices are one tap away: quiet today, a meal, alerts of each kind', async ({ page }) => {
  await open(page, { world: 'monsoon', settings: { reminders: { water: { on: true, mode: 'smart' }, custom: [] } } });
  await ready(page);
  await openReminders(page);
  await expect(page.locator('#rem-list .fl-empty')).toBeVisible();
  await expect(page.locator('#rem-snooze')).toContainText('10 minutes');
  await page.locator('#rem-quiet-row').click();
  await expect(page.locator('#rem-quiet-row')).toContainText('Silent until 4:00 AM.');
  expect((await settings(page)).quietToday).toMatchObject({ day: '2026-12-24', kinds: 'all' });
  await page.locator('#rem-quiet-row').click();
  await expect(page.locator('#rem-quiet')).not.toBeChecked();
  await page.locator('#rem-meal-row').click();
  await expect(page.locator('#rem-meal')).toBeVisible();
  await page.locator('#rem-label').fill('Vitamin D');
  await page.locator('#rem-add').click();
  await expect(page.locator('#rem-list .r4-meal-why')).toContainText(/lunch/i);
  await expect(page.locator('#rem-alerts-row')).toContainText('Drank it, Snooze or Reject');
  await page.locator('#rem-alerts-row').click();
  await page.locator('#al-water [data-v="normal"]').click();
  expect((await settings(page)).alerts).toMatchObject({ water: 'normal' });
  await expect(page.locator('#al-snooze')).toContainText('Reject');
});

test('notifications refused: the switch goes back and the reason stays', async ({ page }) => {
  await page.addInitScript(() => {
    const N = { permission: 'denied', requestPermission: () => Promise.resolve('denied') };
    Object.defineProperty(window, 'Notification', { value: N, configurable: true });
    Object.defineProperty(window, 'PushManager', { value: class {}, configurable: true });
  });
  await open(page);
  await ready(page);
  await openReminders(page);
  await expect(page.locator('#rem-blocked')).toBeVisible();
  await page.locator('#rem-push').locator('xpath=ancestor::label[1]').click();
  await expect(page.locator('#rem-push')).not.toBeChecked();
});

test('a medicine with none left, a habit and a weight', async ({ page }) => {
  await open(page, {
    world: 'himalaya',
    settings: {
      meds: [
        { id: 'm1', name: 'Vitamin D', times: ['09:00'], days: [], stock: 0, low: null, on: true },
        { id: 'm2', name: 'Zinc', times: ['08:00'], days: [], stock: null, low: null, on: true },
      ],
    },
  });
  await ready(page);
  await expect(page.locator('#tk-none')).toHaveText('None left: Vitamin D. Time to refill.');
  await dl(page, 'meds');
  await expect(page.locator('#tk-m-list')).toContainText('None left, time to refill');
  await page.locator('[data-med="m1"]').click();
  await page.locator('#tk-m-stock').fill('30');
  await page.locator('#tk-m-save').click();
  await expect(page.locator('#tk-m-list')).toContainText('30 left');
  await page.locator('#tk-m-done').click();
  await expect(page.locator('#tk-none')).toHaveCount(0);

  await dl(page, 'habits');
  await expect(page.locator('#tk-habits-sheet .fl-empty')).toBeVisible();
  await page.locator('#tk-h-add').click();
  await page.locator('#tk-h-name').fill('Read 10 pages');
  await page.locator('#tk-h-save').click();
  await expect(page.locator('#tk-h-list')).toContainText('Read 10 pages');
  await page.locator('#tk-h-done').click();

  await dl(page, 'weight');
  await page.locator('#tk-w-kg').fill('61.5');
  await page.locator('#tk-w-save').click();
  await expect(page.locator('#tk-w-stats')).toContainText('61.5 kg');
});
