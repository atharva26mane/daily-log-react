import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { seed } from './seed-add';

// Old and new, same seed, same clock, same selectors: the AI page (empty, a local card, AI off, menu, memory).
// Supabase is blocked, so the AI is off and shows its plain message.
const openAi = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  // Talk to AI left Home with the Home restyle (old app PR #15): the + sheet's Ask AI box, sent empty, opens it
  await p.locator('#tabbar [data-tab="add"]').click();
  await p.locator('#qa-ask .go').click();
  await expect(p.locator('#chat-modal.open #chat-input')).toBeVisible();
};
const say = async (p: Page, text: string) => {
  await p.locator('#chat-input').fill(text);
  await p.locator('#chat-send-btn').click();
};

const states: [string, (p: Page) => Promise<void>][] = [
  ['ai-empty', openAi],
  [
    'ai-water-card',
    async (p) => {
      await openAi(p);
      await say(p, 'Drank 500 ml water');
      await expect(p.locator('#chat-log .prop, #chat-log .r2-card')).toBeVisible();
      await p.waitForTimeout(1500);
    },
  ],
  [
    'ai-two-cards',
    async (p) => {
      await openAi(p);
      await say(p, 'water 200 and idli 3 sambar');
      // Two categories, so this goes to the AI path: with the AI off it first waits for the access check (up to 5 s
      // here, as the blocked Supabase request is retried), then says the AI is off. Same wait as ai-off-message.
      await expect(p.locator('#chat-log .bubble.ai, #chat-log .r2-msg--ai').last()).toBeVisible({ timeout: 12000 });
      await p.waitForTimeout(1500);
    },
  ],
  [
    'ai-off-message',
    async (p) => {
      await openAi(p);
      await say(p, 'How is my day going?');
      await expect(p.locator('#chat-log .bubble.ai, #chat-log .r2-msg--ai').last()).toContainText('AI', {
        timeout: 12000,
      });
    },
  ],
  [
    'ai-menu',
    async (p) => {
      await openAi(p);
      await p.locator('#ai-menu-btn').click();
      await expect(p.locator('#ai-menu.open')).toBeVisible();
    },
  ],
  [
    'ai-plan-mode',
    async (p) => {
      await openAi(p);
      await p.locator('#ai-menu-btn').click();
      await p.locator('#ai-menu [data-v3="plan"]').click();
      await expect(p.locator('#chat-plan-btn')).toHaveAttribute('aria-pressed', 'true');
    },
  ],
];

for (const [name, act] of states) {
  for (const which of ['old', 'new'] as const) {
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      await shoot(page, which, name, { ...seed(), settings: { ...seed().settings, aiNotes: ['wakes at 7'] } }, act);
    });
  }
}
