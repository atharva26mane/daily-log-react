import { expect, test, type Page } from '@playwright/test';
import { openSignedIn, openAdvanced, toSettings } from './helpers';
import { seed } from './seed-add';

// Phone-size pictures (390 x 844) of the AI page and the + sheet, for the owner to look at.
// Not a test of the app: it only runs when R2_SHOTS_DIR is set, so CI skips it.
//   R2_SHOTS_DIR=/some/dir R2_BASE=http://localhost:4173/ R2_TAG=after npx playwright test R2-ai-shots
// Every step uses ids that both the old and the new markup have, so the same spec shoots before and after.
const DIR = process.env.R2_SHOTS_DIR || '';
const BASE = process.env.R2_BASE || 'http://localhost:4173/';
const TAG = process.env.R2_TAG || 'after';
const NOW = new Date('2026-12-12T10:18:00');

const COMBOS: [string, string, string][] = [
  ['forest-light', 'forest', 'light'],
  ['volcano-dark', 'volcano', 'dark'],
  ['himalaya-light', 'himalaya', 'light'],
];

const openPlus = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await p.locator('#tabbar [data-tab="add"]').click();
  await expect(p.locator('#qa-modal.open')).toBeVisible();
};
const openAi = async (p: Page) => {
  await openPlus(p);
  await p.locator('#qa-ask .go').click();
  await expect(p.locator('#chat-modal.open #chat-input')).toBeVisible();
};
const say = async (p: Page, text: string) => {
  await p.locator('#chat-input').fill(text);
  await p.locator('#chat-send-btn').click();
};

type Opts = { settings?: Record<string, unknown>; ai?: object };
const J = (o: object) => ({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [], ...o });
const SCREENS: [string, (p: Page) => Promise<void>, Opts?][] = [
  ['plus-sheet', async (p) => openPlus(p)],
  [
    'entry-sheet',
    async (p) => {
      await openPlus(p);
      await p.locator('#qa-modal .qa-t[data-qa="entry"]').click();
      await expect(p.locator('#entry-modal.open #entry-text-input')).toBeVisible();
      await p.locator('#entry-text-input').fill('idli 3 sambar');
    },
  ],
  [
    'entry-category',
    async (p) => {
      await openPlus(p);
      await p.locator('#qa-cats [data-cat="sleep"]').click();
      await expect(p.locator('#entry-modal.open #entry-text-input')).toBeVisible();
    },
  ],
  ['ai-empty', async (p) => openAi(p)],
  [
    'ai-water-card',
    async (p) => {
      await openAi(p);
      await say(p, 'Drank 500 ml water');
      await expect(p.locator('#chat-log')).toContainText('500');
      await p.waitForTimeout(1800);
    },
    { settings: { aiAutoWater: false } },
  ],
  [
    'ai-todo-card',
    async (p) => {
      await openAi(p);
      await say(p, 'Add to-do: call home at 7 pm');
      await expect(p.locator('#chat-log')).toContainText('Call home');
      await p.waitForTimeout(1800);
    },
    {
      ai: J({
        reply: 'I will add the to-do Call home at 7 PM. Okay?',
        todos: [{ text: 'Call home', time: '19:00', when: 'today' }],
      }),
    },
  ],
  [
    'ai-reminder-card',
    async (p) => {
      await openAi(p);
      await say(p, 'Remind me to sleep at 11 pm');
      await expect(p.locator('#chat-log')).toContainText('sleep');
      await p.waitForTimeout(2000);
    },
    {
      ai: J({
        reply: 'I will remind you to sleep at 11 PM every day. Okay?',
        reminders: [{ label: 'Sleep', time: '23:00', repeat: 'daily' }],
      }),
    },
  ],
  [
    'ai-multi-card',
    async (p) => {
      await openAi(p);
      await say(p, 'poha and iron tablet');
      await expect(p.locator('#chat-log')).toContainText('things to save', { timeout: 12000 });
      await p.waitForTimeout(1500);
    },
    {
      ai: J({
        reply: 'I will add poha to Food and iron tablet to Medicines.',
        entries: [
          { text: 'poha', category: 'food', time: '09:00', day: 'today' },
          { text: 'iron tablet', category: 'medicines', time: '09:00', day: 'today' },
        ],
      }),
    },
  ],
  [
    'ai-medicine-card',
    async (p) => {
      await openAi(p);
      await say(p, 'iron tablet');
      await expect(p.locator('#chat-log')).toContainText('iron', { timeout: 12000 });
      await p.waitForTimeout(1800);
    },
    {
      ai: J({
        reply: 'I will add iron tablet to Medicines.',
        entries: [{ text: 'iron tablet', category: 'medicines', time: '09:00', day: 'today' }],
      }),
    },
  ],
  [
    'ai-plan-card',
    async (p) => {
      await openAi(p);
      await p.locator('#ai-menu-btn').click();
      await p.locator('#ai-menu [data-v3="plan"]').click();
      await say(p, 'Walk 5 km a week');
      await expect(p.locator('#chat-log')).toContainText('Walk', { timeout: 12000 });
      await p.waitForTimeout(2500);
    },
    {
      ai: J({
        reply: 'Here is a plan to walk 5 km this week. Okay?',
        plan: {
          title: 'Walk 5 km this week',
          steps: [
            { text: 'Walk 1 km today', due: 'today' },
            { text: 'Walk 2 km on Monday', due: 'tomorrow' },
            { text: 'Walk 2 km on Thursday', due: '' },
          ],
        },
      }),
    },
  ],
  [
    'ai-food-card',
    async (p) => {
      await openAi(p);
      await say(p, 'idli 3 sambar');
      await expect(p.locator('#chat-log')).toContainText('idli');
      await p.waitForTimeout(1800);
    },
  ],
  [
    'ai-saved',
    async (p) => {
      await openAi(p);
      await say(p, 'Drank 500 ml water');
      await expect(p.locator('#chat-log')).toContainText('Saved');
      await p.waitForTimeout(1500);
    },
  ],
  [
    'ai-menu',
    async (p) => {
      await openAi(p);
      await p.locator('#ai-menu-btn').click();
      await expect(p.locator('#ai-menu.open')).toBeVisible();
      await p.waitForTimeout(300);
    },
  ],
  [
    'ai-plan-mode',
    async (p) => {
      await openAi(p);
      await p.locator('#ai-menu-btn').click();
      await p.locator('#ai-menu [data-v3="plan"]').click();
      await p.waitForTimeout(300);
    },
  ],
  [
    'ai-typing',
    async (p) => {
      await openAi(p);
      await p.locator('#chat-input').fill('How is my day going');
    },
  ],
  [
    'ai-off-reply',
    async (p) => {
      await openAi(p);
      await say(p, 'How is my day going?');
      await expect(p.locator('#chat-log')).toContainText('AI', { timeout: 12000 });
      await p.waitForTimeout(800);
    },
  ],
  [
    'ai-memory',
    async (p) => {
      await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
      await toSettings(p);
      await openAdvanced(p);
      await p.locator('#set-mem-row').click();
      await expect(p.locator('#mem-modal.open')).toBeVisible();
    },
    { settings: { aiNotes: ['wakes at 7', 'bottle is 1 litre'] } },
  ],
];

test.describe('R2 screenshots', () => {
  test.skip(!DIR, 'set R2_SHOTS_DIR to take the pictures');
  for (const [name, act, opts] of SCREENS) {
    for (const [combo, theme, mode] of COMBOS) {
      test(`${name} ${combo} ${TAG}`, async ({ page }) => {
        const s = seed();
        await page.clock.setFixedTime(NOW);
        await page.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
        await openSignedIn(
          page,
          {
            data: s.data,
            settings: { ...s.settings, ...(opts?.settings || {}) },
            extra: {
              daily_log_theme_v1: theme,
              daily_log_ds_v1: JSON.stringify({ mode }),
              ...(opts?.ai
                ? {
                    daily_log_auth_v1: JSON.stringify({
                      uid: '00000000-0000-4000-8000-000000000001',
                      email: 'test@example.com',
                      name: 'Test',
                      status: 'approved',
                      ai: true,
                      admin: false,
                    }),
                  }
                : {}),
            },
          },
          BASE,
        );
        if (opts?.ai) {
          const body = JSON.stringify({ text: JSON.stringify(opts.ai), provider: 'mock', model: 'mock' });
          await page.route('**/functions/v1/ai**', (r) =>
            r.request().method() === 'OPTIONS'
              ? r.fulfill({
                  status: 204,
                  headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
                })
              : r.fulfill({
                  status: 200,
                  contentType: 'application/json',
                  headers: { 'access-control-allow-origin': '*' },
                  body,
                }),
          );
        }
        await page.waitForTimeout(800);
        await act(page);
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${DIR}/${name}__${combo}__${TAG}.png` });
      });
    }
  }
});
