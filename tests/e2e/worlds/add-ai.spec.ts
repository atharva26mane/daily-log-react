// The + sheet, entry sheet, Talk to AI and the to-do list in the living worlds, by real taps.
import { expect, test, type Page } from '@playwright/test';
import { NOW, SEEDS, WORLDS, openWorld } from './seed';
import { openSignedIn } from '../helpers';

test.use({ hasTouch: true });

const DAY = '2026-12-24';
const auth = (ai: boolean) =>
  JSON.stringify({
    uid: '00000000-0000-4000-8000-000000000001',
    email: 'test@example.com',
    name: 'Test',
    status: 'approved',
    ai,
    admin: false,
  });
const AI_ON = { daily_log_auth_v1: auth(true) };
const LINE = 'Tell me something kind about my week at the office';

const day = (p: Page) =>
  p.evaluate(
    (d) => (JSON.parse(localStorage.getItem('daily_log_data_v1') || '{}')[d] || []) as { text: string; cat: string }[],
    DAY,
  );
const todos = (p: Page) =>
  p.evaluate(
    () =>
      (JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}').todos || []) as {
        id: string;
        text: string;
        when: string;
      }[],
  );
const count = async (p: Page, text: string) => (await day(p)).filter((e) => e.text === text).length;

async function plus(p: Page) {
  await p.locator('#tabbar [data-tab="add"]').tap();
  await expect(p.locator('#qa-modal.open #qa-input')).toBeVisible();
}
async function say(p: Page, text: string) {
  await p.locator('#wd-say').fill(text);
  await p.locator('#wd-say').press('Enter');
}
async function openAi(p: Page) {
  await plus(p);
  await p.locator('#qa-ask .go').tap();
  await expect(p.locator('#chat-modal.open #chat-input')).toBeVisible();
}
/** The AI server: one answer per call, after `ms`. */
async function aiServer(p: Page, reply: (n: number) => string | null, ms = 0) {
  let n = 0;
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await p.route('**/functions/v1/ai**', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    const text = reply(n++);
    if (ms) await new Promise((f) => setTimeout(f, ms));
    if (text === null) return r.fulfill({ status: 503, headers, json: { why: 'busy' } }).catch(() => {});
    return r
      .fulfill({
        status: 200,
        headers,
        json: { text: JSON.stringify({ action: 'none', reply: text, entries: [] }), provider: 'm', model: 'm' },
      })
      .catch(() => {});
  });
  return () => n;
}
async function swipe(p: Page, sel: string, dx: number) {
  const row = p.locator(sel);
  await row.scrollIntoViewIfNeeded();
  const b = (await row.boundingBox())!;
  const c = await p.context().newCDPSession(p);
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 6; i++)
    await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 6, y }] });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  // a tap right after a swipe is ignored on purpose (400 ms)
  await p.waitForTimeout(500);
}

for (const w of WORLDS)
  test(`${w}: every tile and starter is there, nothing sticks out, 360 px`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await openWorld(page, w);
    await plus(page);
    await page.locator('#qa-more-row').tap();
    for (const t of ['water', 'entry', 'todo', 'reminder', 'checkin', 'caffeine', 'meds', 'habits', 'weight'])
      await expect(page.locator(`#qa-modal [data-qa="${t}"] .wa-obj img`)).toHaveJSProperty('complete', true);
    const cut = await page.evaluate(() => {
      const s = document.querySelector('#qa-modal .sheet') as HTMLElement;
      const out: string[] = [];
      if (s.scrollWidth > s.clientWidth + 1) out.push('sideways');
      s.querySelectorAll<HTMLElement>('.r2-sig, .qa-t, .qa-more-row').forEach((e) => {
        if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)
          out.push(e.id || e.dataset.qa || e.className);
        if (e.offsetHeight < 44 || e.offsetWidth < 44) out.push('small ' + e.className);
      });
      return out;
    });
    expect(cut).toEqual([]);
    await page.locator('#qa-ask .go').tap();
    await expect(page.locator('#chat-modal [data-scene]')).toHaveAttribute('data-scene', w);
    await expect(page.locator('#chat-log [data-start]')).toHaveCount(4);
    await page.locator('#chat-log [data-start="2"]').tap();
    await expect(page.locator('#chat-input')).toHaveValue('I had ');
    await expect(page.locator('#chat-send-btn')).toBeInViewport();
  });

test('a double tap on Water or Save adds once', async ({ page }) => {
  await openWorld(page, 'forest');
  await plus(page);
  const before = (await day(page)).length;
  const at = (await page.locator('#qa-modal [data-qa="water"]').boundingBox())!;
  await page.touchscreen.tap(at.x + 40, at.y + 30);
  await page.touchscreen.tap(at.x + 40, at.y + 30);
  await expect.poll(async () => (await day(page)).length).toBe(before + 1);

  await page.waitForTimeout(500);
  await plus(page);
  await page.locator('#qa-modal [data-qa="entry"]').tap();
  await page.locator('#entry-text-input').fill('Zxq double tap');
  const s = (await page.locator('#save-entry-btn').boundingBox())!;
  await page.touchscreen.tap(s.x + 40, s.y + 20);
  await page.touchscreen.tap(s.x + 40, s.y + 20);
  await expect.poll(() => count(page, 'Zxq double tap')).toBe(1);
  await page.waitForTimeout(600);
  expect(await count(page, 'Zxq double tap')).toBe(1);
});

test('AI off: a line typed on Home shows at once, says why, and can be saved once', async ({ page }) => {
  await openWorld(page, 'forest');
  await say(page, LINE);
  await expect(page.locator('#chat-log .r2-msg--user')).toHaveText(LINE);
  await expect(page.locator('.wa-kept')).toContainText('Your message is kept', { timeout: 12000 });
  await expect(page.locator('#chat-log')).toContainText('AI is not switched on for your account');
  await page.locator('[data-keep]').tap();
  await expect(page.locator('.wa-kept')).toContainText('saved in your day');
  expect(await count(page, LINE)).toBe(1);
});

test('AI off: water typed on Home is still logged, once, with Undo', async ({ page }) => {
  await openWorld(page, 'ocean');
  await say(page, 'Drank 300 ml water');
  await expect.poll(async () => (await day(page)).filter((e) => /300 ?ml/.test(e.text)).length).toBe(1);
  await page.locator('[data-v3undo]').tap();
  await expect.poll(async () => (await day(page)).filter((e) => /300 ?ml/.test(e.text)).length).toBe(0);
});

test('no internet: says so, and Try again sends the same line when it is back', async ({ page, context }) => {
  await openWorld(page, 'monsoon', 'normal', AI_ON);
  await expect(page.locator('#qa-modal')).toBeAttached();
  await context.setOffline(true);
  await say(page, LINE);
  await expect(page.locator('.wa-kept')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#chat-log')).toContainText('No internet');
  await context.setOffline(false);
  await aiServer(page, () => 'You did well this week.');
  await page.locator('[data-retry]').tap();
  await expect(page.locator('#chat-log')).toContainText('You did well this week.');
  await expect(page.locator('#chat-log .r2-msg--user')).toHaveCount(1);
});

test('AI slow, then failing: a second line waits, a draft stays, nothing is lost', async ({ page }) => {
  await openWorld(page, 'forest', 'normal', AI_ON);
  const calls = await aiServer(page, (n) => (n === 0 ? 'First answer.' : null), 2500);
  await say(page, LINE);
  await expect(page.locator('.r2-thinking')).toBeVisible();
  await page.locator('#chat-input').fill('half a thought');
  await page.locator('#ai-back').tap();
  await say(page, 'Tell me one more kind thing about the month');
  await expect(page.locator('.is-waiting')).toContainText('one more kind thing');
  await expect(page.locator('#chat-input')).toHaveValue('half a thought');
  await expect(page.locator('#chat-log')).toContainText('First answer.', { timeout: 10000 });
  await expect(page.locator('.wa-kept')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#chat-log .r2-msg--user')).toHaveCount(2);
  await expect(page.locator('#chat-input')).toHaveValue('half a thought');
  expect(calls()).toBe(2);
});

for (const mode of ['late', 'never'] as const)
  test(`the AI code comes ${mode}: the typed line is shown and kept`, async ({ page }) => {
    let let_ = () => {};
    const gate = new Promise<void>((r) => (let_ = r));
    await page.route('**/assets/*.js', async (r) => {
      const res = await r.fetch();
      const body = await res.text();
      if (!body.includes('chat-send-btn')) return r.fulfill({ response: res, body });
      if (mode === 'never') return r.abort();
      await gate;
      return r.fulfill({ response: res, body });
    });
    await openWorld(page, 'forest');
    await say(page, LINE);
    await expect(page.locator('#ai-gate blockquote')).toHaveText(LINE);
    if (mode === 'late') {
      await expect(page.locator('#ai-gate')).toContainText('Opening Talk to AI');
      let_();
      await expect(page.locator('#chat-log .r2-msg--user')).toHaveText(LINE);
      await expect(page.locator('#ai-gate')).toHaveCount(0);
    } else {
      await expect(page.locator('#ai-gate')).toContainText('could not open');
      await page.locator('#ai-gate-save').tap();
      await expect.poll(() => count(page, LINE)).toBe(1);
      await expect(page.locator('#ai-gate')).toHaveCount(0);
    }
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

test('keyboard open and a very long message: the box and Send stay in view', async ({ page }) => {
  await openWorld(page, 'volcano');
  await openAi(page);
  const kb = () =>
    page.evaluate(() => {
      Object.defineProperty(window.visualViewport!, 'height', {
        configurable: true,
        get: () => window.innerHeight - 340,
      });
      window.visualViewport!.dispatchEvent(new Event('resize'));
    });
  await kb();
  await expect(page.locator('body')).toHaveClass(/kb-open/);
  const long = 'I thought about many things today and '.repeat(60).trim();
  await page.locator('#chat-input').fill(long);
  await page.waitForTimeout(400);
  for (const s of ['#chat-input', '#chat-send-btn']) {
    const b = (await page.locator(s).boundingBox())!;
    expect(b.y).toBeGreaterThan(0);
    expect(b.y + b.height).toBeLessThanOrEqual(844 - 340);
  }
  await page.locator('#chat-send-btn').tap();
  await expect(page.locator('#chat-log .r2-msg--user')).toHaveText(long);
  expect(
    await page.evaluate(
      () => document.querySelector('#chat-log')!.scrollWidth <= document.querySelector('#chat-log')!.clientWidth + 1,
    ),
  ).toBe(true);
  await page.locator('#ai-back').tap();
  await page.locator('#tabbar [data-tab="add"]').evaluate((e: HTMLElement) => e.click());
  await page.locator('#qa-modal [data-qa="entry"]').tap();
  await page.locator('#entry-text-input').fill('Walk');
  await page.waitForTimeout(500);
  for (const s of ['#entry-text-input', '#save-entry-btn']) {
    const b = (await page.locator(s).boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.y + b.height).toBeLessThanOrEqual(844 - 340);
  }
});

test('the microphone: big listening state, the words land in the box, plan mode', async ({ page }) => {
  await page.addInitScript(() => {
    class R {
      onresult: ((e: unknown) => void) | null = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(() => this.onstart?.(), 20);
        setTimeout(() => this.onresult?.({ results: [[{ transcript: 'walked to the station' }]] }), 60);
      }
      stop() {
        this.onend?.();
      }
    }
    Object.assign(window, { SpeechRecognition: R, webkitSpeechRecognition: R });
  });
  await openWorld(page, 'himalaya');
  await plus(page);
  await page.locator('#qa-mic').tap();
  await expect(page.locator('.wa-listen')).toContainText('walked to the station');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.locator('.wa-listen-b').tap();
  await expect(page.locator('.wa-listen')).toHaveCount(0);
  await expect(page.locator('#chat-input')).toHaveValue('walked to the station');
  await page.locator('#chat-plan-btn').tap();
  await expect(page.locator('#chat-input')).toHaveAttribute('placeholder', /goal to plan/);
});

test('100 to-dos: every when, no double add, swipe left deletes with Undo, swipe right edits', async ({ page }) => {
  await page.clock.install({ time: new Date(NOW) });
  const many = Array.from({ length: 100 }, (_, i) => ({
    id: 'm' + i,
    text: 'Job ' + i,
    when: 'today',
    due: DAY,
    time: '',
    done: false,
    createdAt: i,
  }));
  await openSignedIn(page, {
    data: SEEDS.normal.data,
    settings: { waterTarget: 2500, todos: many },
    extra: { daily_log_look_v1: 'worlds', daily_log_theme_v1: 'forest' },
  });
  await plus(page);
  await page.locator('#qa-modal [data-qa="todo"]').tap();
  await expect(page.locator('#td-list .td-row')).toHaveCount(100);
  for (const w of ['today', 'tomorrow', 'week', '2weeks', 'month', 'daily']) {
    await page.locator(`#td-when [data-when="${w}"]`).tap();
    await page.locator('#td-input').fill('Fresh ' + w);
    const b = (await page.locator('.td-addbtn').boundingBox())!;
    await page.touchscreen.tap(b.x + 20, b.y + 20);
    await page.touchscreen.tap(b.x + 20, b.y + 20);
  }
  await expect.poll(async () => (await todos(page)).filter((t) => /^Fresh/.test(t.text)).length).toBe(6);

  await swipe(page, '#td-list .td-row[data-id="m5"]', -180);
  await expect(page.locator('#td-list .td-row[data-id="m5"]')).toHaveCount(0);
  await page.locator('#td-undo.show button').tap();
  await expect(page.locator('#td-list .td-row[data-id="m5"]')).toHaveCount(1);
  await swipe(page, '#td-list .td-row[data-id="m6"]', 180);
  await expect(page.locator('#td-list .td-row[data-id="m6"]')).toHaveClass(/open/);
  await page.locator('#td-list .td-row[data-id="m6"] [data-move="tomorrow"]').tap();
  await expect.poll(async () => (await todos(page)).find((t) => t.id === 'm6')?.when).toBe('tomorrow');
  await page.locator('#td-list .td-row[data-id="m7"] .td-check').tap();
  await expect(page.locator('#td-list .td-row[data-id="m7"]')).toHaveCount(0);
});

test('the previous design keeps its own + sheet and AI page', async ({ page }) => {
  await openWorld(page, 'forest', 'normal', { daily_log_look_v1: 'classic' });
  await plus(page);
  await expect(page.locator('#qa-modal .ds-tile.qa-t')).toHaveCount(6);
  await page.locator('#qa-ask .go').tap();
  await expect(page.locator('input#chat-input')).toBeVisible();
  await expect(page.locator('.wa-scene, .wa-obj')).toHaveCount(0);
});
