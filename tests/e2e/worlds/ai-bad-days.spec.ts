// Check H of the loop (docs/loop/LOOP.md): bad days while the AI works. The + sheet's Add entry and Talk to AI
// when the AI server fails, there is no internet, or the app is closed before the answer comes. Nothing typed
// may be lost, and nothing may be saved twice.
import { expect, test, type Page } from '@playwright/test';
import { openWorld } from './seed';

test.use({ hasTouch: true });

const DAY = '2026-12-24';
const AI_ON = {
  daily_log_auth_v1: JSON.stringify({
    uid: '00000000-0000-4000-8000-000000000001',
    email: 'test@example.com',
    name: 'Test',
    status: 'approved',
    ai: true,
    admin: false,
  }),
};
// no keyword sorts this line, so Save asks the AI
const ODD = 'zorbled the quendle near the old tram stop';
const LINE = 'Tell me something kind about my week at the office';
const SECOND = 'And one more kind thing about the month';
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const count = (p: Page, text: string) =>
  p.evaluate(
    ([d, t]) =>
      ((JSON.parse(localStorage.getItem('daily_log_data_v1') || '{}')[d] || []) as { text: string }[]).filter(
        (e) => e.text === t,
      ).length,
    [DAY, text],
  );
/** The AI server: 'fail' answers 503, 'hang' never answers, else a reply after `ms`. */
async function aiServer(p: Page, mode: 'fail' | 'hang' | string, ms = 0) {
  await p.route('**/functions/v1/ai**', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (mode === 'hang') return;
    if (ms) await new Promise((f) => setTimeout(f, ms));
    if (mode === 'fail') return r.fulfill({ status: 503, headers, json: { why: 'busy' } }).catch(() => {});
    return r
      .fulfill({
        status: 200,
        headers,
        json: { text: JSON.stringify({ action: 'none', reply: mode, entries: [] }), provider: 'm', model: 'm' },
      })
      .catch(() => {});
  });
}
async function entry(p: Page) {
  await p.waitForFunction(() => !!(window as unknown as { __dl?: unknown }).__dl);
  await p.evaluate(
    (d) => (window as unknown as { __dl: { open: (n: string, a: unknown) => void } }).__dl.open('entry', { day: d }),
    DAY,
  );
  await expect(p.locator('#entry-modal.open #entry-text-input')).toBeVisible();
}
async function say(p: Page, text: string) {
  await p.locator('#wd-say').fill(text);
  await p.locator('#wd-say').press('Enter');
}

test('Add entry, AI server failing: saved once, sorted by keywords, says so', async ({ page }) => {
  await openWorld(page, 'forest', 'normal', AI_ON);
  await aiServer(page, 'fail');
  await entry(page);
  await page.locator('#entry-text-input').fill(ODD);
  await page.locator('#save-entry-btn').tap();
  await page
    .locator('#save-entry-btn')
    .tap({ timeout: 1000 })
    .catch(() => {});
  await expect(page.locator('#entry-modal.open')).toHaveCount(0, { timeout: 20_000 });
  await expect(page.locator('body')).toContainText('AI not available, used keyword sorting');
  expect(await count(page, ODD)).toBe(1);
  await entry(page);
  await expect(page.locator('#entry-text-input')).toHaveValue('');
});

test('Add entry, no internet: saved once on this phone, still there after a reload', async ({ page, context }) => {
  await openWorld(page, 'forest', 'normal', AI_ON);
  // the sheet's code loads once first: in the app it ships inside the APK, here it comes from the test server
  await entry(page);
  await page.locator('#cancel-entry-btn').tap();
  await context.setOffline(true);
  await entry(page);
  await page.locator('#entry-text-input').fill(ODD);
  await page.locator('#save-entry-btn').tap();
  await expect(page.locator('#entry-modal.open')).toHaveCount(0, { timeout: 20_000 });
  expect(await count(page, ODD)).toBe(1);
  await context.setOffline(false);
  await page.reload();
  await expect(page.locator('#wd-say')).toBeAttached({ timeout: 20_000 });
  expect(await count(page, ODD)).toBe(1);
});

for (const how of ['Cancel', 'a reload'] as const)
  test(`Add entry, AI slow, then ${how} while sorting: nothing saved, the line is still there`, async ({ page }) => {
    await openWorld(page, 'forest', 'normal', AI_ON);
    await aiServer(page, 'hang');
    await entry(page);
    await page.locator('#entry-text-input').fill(ODD);
    await page.locator('#save-entry-btn').tap();
    await expect(page.locator('#save-entry-btn')).toHaveText('Sorting');
    if (how === 'Cancel') await page.locator('#cancel-entry-btn').tap();
    else {
      await page.reload();
      await expect(page.locator('#wd-say')).toBeAttached({ timeout: 20_000 });
    }
    expect(await count(page, ODD)).toBe(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await entry(page);
    await expect(page.locator('#entry-text-input')).toHaveValue(ODD);
  });

test('Talk to AI: the app closed before the answer came, with a second line waiting: both lines are kept', async ({
  page,
}) => {
  await openWorld(page, 'forest', 'normal', AI_ON);
  await aiServer(page, 'hang');
  await say(page, LINE);
  await expect(page.locator('.r2-thinking')).toBeVisible();
  await page.locator('#chat-input').fill(SECOND);
  await page.locator('#chat-input').press('Enter');
  await expect(page.locator('.is-waiting')).toContainText('one more kind thing');
  await page.reload();
  await expect(page.locator('#wd-say')).toBeAttached({ timeout: 20_000 });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.waitForFunction(() => !!(window as unknown as { __dl?: unknown }).__dl);
  await page.evaluate(() => (window as unknown as { __dl: { open: (n: string) => void } }).__dl.open('ai'));
  await expect(page.locator('#chat-modal.open #chat-input')).toBeVisible();
  const log = page.locator('#chat-log');
  await expect(log).toContainText(LINE);
  // each line that got no answer can be sent again or saved as a note
  await expect(page.locator('.wa-kept')).toHaveCount(2);
  await expect(log).toContainText('The app closed before the answer came.');
  // the second line was never sent, and nothing is sent by itself
  await expect(log).toContainText(SECOND);
  await expect(page.locator('.r2-thinking')).toHaveCount(0);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/parity/loop-ai-closed-midanswer.png' });
});
