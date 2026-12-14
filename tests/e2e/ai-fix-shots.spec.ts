import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { seed } from './seed-add';

// Phone-size pictures (390 x 844) of the owner's AI chat of 14 Dec, for the owner to look at (ask G).
// In CI they go to test-results/parity, which CI saves to the parity-shots-<branch> branch.
// The AI server is mocked with what the real AI answered that day, so the same spec shows the old app's
// mistakes (before) and the new app, which no longer needs the AI for these messages (after).
// Locally: AIG_SHOTS_DIR=/some/dir AIG_TAG=after npx playwright test ai-fix-shots.
const DIR = process.env.AIG_SHOTS_DIR || (process.env.CI ? 'test-results/parity' : '');
const BASE = process.env.AIG_BASE || 'http://localhost:4173/';
const TAG = process.env.AIG_TAG || 'before';
const NOW = new Date('2026-12-14T11:32:00');

const COMBOS: [string, string, string][] = [
  ['forest-light', 'forest', 'light'],
  ['volcano-dark', 'volcano', 'dark'],
  ['himalaya-light', 'himalaya', 'light'],
];

const J = (o: object) => ({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [], ...o });
const food = (text: string, time: string) => ({ text, category: 'food', time, day: 'today' });
// What the AI answered to each message in the owner's chat.
const AI = [
  J({
    reply: 'I will add 2 idlis to Food at 11 PM. How many cups of adrak chai did you have?',
    entries: [food('2 idlis', '23:00')],
  }),
  J({ reply: 'I will add 2 idlis to Food at 11 AM. Okay?', entries: [food('2 idlis', '11:00')] }),
  J({ reply: 'I will add 2 idlis to Food at 11 AM. Okay?', entries: [food('2 idlis', '11:00')] }),
  J({
    reply: 'I will add You are adding it as Lunch to Food. Okay?',
    entries: [food('You are adding it as Lunch', '11:32')],
  }),
];
const CHAT = [
  'i had 2 idlis at 11pm today and adrak chai also',
  'sorry 11 am as midday snack',
  'not lunch but snack',
  'You are adding it as Lunch',
];

const openAi = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await p.locator('#tabbar [data-tab="add"]').click();
  await expect(p.locator('#qa-modal.open')).toBeVisible();
  await p.locator('#qa-ask .go').click();
  await expect(p.locator('#chat-modal.open #chat-input')).toBeVisible();
};
// The owner's phone sent the first message twice; a quick double Enter does the same here.
const say = async (p: Page, text: string, double = false) => {
  const inp = p.locator('#chat-input');
  await inp.fill(text);
  await inp.press('Enter');
  if (double) await inp.press('Enter').catch(() => {});
  await expect(p.locator('#chat-log .r2-thinking')).toHaveCount(0, { timeout: 12000 });
  await p.waitForTimeout(1200);
};
const bottom = async (p: Page) => {
  await p.locator('#chat-log').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await p.waitForTimeout(300);
};

const SCREENS: [string, (p: Page) => Promise<void>][] = [
  ['first-message', async (p) => say(p, CHAT[0], true)],
  [
    'after-corrections',
    async (p) => {
      for (let i = 0; i < CHAT.length; i++) await say(p, CHAT[i], i === 0);
      await bottom(p);
    },
  ],
  [
    'added',
    async (p) => {
      for (let i = 0; i < CHAT.length; i++) await say(p, CHAT[i], i === 0);
      const all = p.locator('#chat-log .r2-all').last();
      if (await all.count()) await all.click();
      else await p.locator('#chat-log [data-act="add"]').last().click();
      await p.waitForTimeout(1200);
      await bottom(p);
    },
  ],
];

for (const [combo, theme, mode] of COMBOS) {
  for (const [name, act] of SCREENS) {
    test(`aig ${name} ${combo} ${TAG}`, async ({ page }) => {
      test.skip(!DIR, 'AIG_SHOTS_DIR not set (and not CI)');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.clock.setFixedTime(NOW);
      await page.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
      const s = seed();
      await openSignedIn(
        page,
        {
          data: s.data,
          settings: s.settings,
          extra: {
            daily_log_theme_v1: theme,
            daily_log_ds_v1: JSON.stringify({ mode }),
            daily_log_auth_v1: JSON.stringify({
              uid: '00000000-0000-4000-8000-000000000001',
              email: 'test@example.com',
              name: 'Test',
              status: 'approved',
              ai: true,
              admin: false,
            }),
          },
        },
        BASE,
      );
      let call = 0;
      await page.route('**/functions/v1/ai**', (r) => {
        if (r.request().method() === 'OPTIONS')
          return r.fulfill({
            status: 204,
            headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
          });
        const ans = AI[Math.min(call++, AI.length - 1)];
        return r.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ text: JSON.stringify(ans), provider: 'mock', model: 'mock' }),
        });
      });
      await page.waitForTimeout(800);
      await openAi(page);
      await act(page);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${DIR}/aig-${TAG}-${name}-${combo}.png` });
    });
  }
}
