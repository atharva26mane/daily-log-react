import { expect, test, type Page } from '@playwright/test';
import { openSignedIn, openAdvanced, toSettings } from './helpers';
import { FIXED_NOW } from './parity';
import { seed, TODAY } from './seed-add';

// + sheet, Add / Edit entry and the AI page on the new app. Supabase is blocked, so AI is off:
// typing in the AI box uses the local parser, and other questions get the "AI is off" message.
async function start(page: Page) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, seed());
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
}
async function saved(page: Page, day = TODAY): Promise<{ id: string; text: string; cat: string; time: string }[]> {
  return page.evaluate((k) => {
    const all = JSON.parse(localStorage.getItem('daily_log_data_v1') || '{}');
    return all[k] || [];
  }, day);
}
const plus = async (page: Page) => {
  await page.locator('.tab[data-tab="add"]').click();
  await expect(page.locator('#qa-modal')).toHaveClass(/\bopen\b/);
};

test('+ > Entry: type, save, the entry is stored and shown', async ({ page }) => {
  await start(page);
  await plus(page);
  await page.locator('.qa-t[data-qa="entry"]').click();
  await expect(page.locator('#entry-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#modal-title')).toHaveText('Add entry');
  await page.locator('#entry-text-input').fill('banana shake 300');
  await page.locator('#save-entry-btn').click();
  await expect(page.locator('#entry-modal')).not.toHaveClass(/\bopen\b/);
  await expect.poll(async () => (await saved(page)).map((e) => e.text)).toContain('banana shake 300');
  const e = (await saved(page)).find((x) => x.text === 'banana shake 300')!;
  expect(e.cat).toBe('food');
  expect(e.time).toBe('10:18');
  // in the day's cards (off Home today since the Home restyle, shown on a past day)
  await expect(page.locator(`.entry-item[data-id="${e.id}"]`)).toBeAttached();
});

test('Again chips fill the line; Enter saves', async ({ page }) => {
  await start(page);
  await plus(page);
  await page.locator('.qa-t[data-qa="entry"]').click();
  await page.locator('#entry-again [data-again]', { hasText: 'idli 3 sambar' }).click();
  await expect(page.locator('#entry-text-input')).toHaveValue('idli 3 sambar');
  await expect(page.locator('#entry-modal [data-v][aria-checked="true"]')).toHaveAttribute('data-v', 'food');
  await page.locator('#entry-text-input').press('Enter');
  await expect.poll(async () => (await saved(page)).map((e) => e.text)).toContain('idli 3 sambar');
});

test('edit an entry from a past day, then delete it with Undo', async ({ page }) => {
  // the entry cards are off Home today since the Home restyle (old PR #15); a past day still shows them
  const DAY = '2026-12-11';
  await start(page);
  await page.locator(`#hx-week .ds-day[data-key="${DAY}"]`).click();
  await page.locator('.hist-card-act[data-open]').click();
  await page.locator('.entry-item[data-id="b1"]').click();
  await expect(page.locator('#modal-title')).toHaveText('Edit entry');
  await expect(page.locator('#entry-text-input')).toHaveValue('idli 3 sambar');
  await page.locator('#entry-text-input').fill('idli 3 sambar and tea');
  await page.locator('#save-entry-btn').click();
  await expect
    .poll(async () => (await saved(page, DAY)).find((e) => e.id === 'b1')?.text)
    .toBe('idli 3 sambar and tea');
  await page.locator('.entry-item[data-id="b1"]').click();
  await page.locator('#delete-entry-btn').click();
  await expect(page.locator('#undo-bar')).toHaveClass(/\bshow\b/);
  await expect.poll(async () => (await saved(page, DAY)).map((e) => e.id)).toEqual(['b2']);
  await page.locator('#undo-bar button').click();
  await expect.poll(async () => (await saved(page, DAY)).map((e) => e.id).sort()).toEqual(['b1', 'b2']);
});

test('+ > Water logs the next sip', async ({ page }) => {
  await start(page);
  await plus(page);
  await page.locator('.qa-t[data-qa="water"]').click();
  await expect(page.locator('#toast')).toHaveText('Added 250 ml');
  await expect.poll(async () => (await saved(page)).filter((e) => e.text === 'water 250ml').length).toBe(2);
});

test('Ask AI from +: a water line becomes a card and is saved by itself, with Undo', async ({ page }) => {
  await start(page);
  await plus(page);
  await page.locator('#qa-input').fill('Drank 500 ml water');
  await page.locator('#qa-ask .go').click();
  await expect(page.locator('#chat-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#chat-log .r2-msg--user')).toHaveText('Drank 500 ml water');
  await expect(page.locator('#chat-log .r2-autotext')).toHaveText('Saved 500 ml of water.');
  await expect.poll(async () => (await saved(page)).filter((e) => e.text === 'water 500ml').length).toBe(1);
  await page.locator('#chat-log [data-v3undo]').click();
  await expect(page.locator('#toast')).toHaveText('Undone. Nothing was saved.');
  await expect.poll(async () => (await saved(page)).filter((e) => e.text === 'water 500ml').length).toBe(0);
});

test('AI page with AI off (network blocked): the plain off message', async ({ page }) => {
  await start(page);
  // Talk to AI left Home with the Home restyle: the + sheet's Ask AI box, sent empty, opens the chat
  await plus(page);
  await page.locator('#qa-ask .go').click();
  await expect(page.locator('#chat-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#ai-hello-h')).toHaveText('Good morning, Test');
  await page.locator('#chat-input').fill('How is my day going?');
  await page.locator('#chat-send-btn').click();
  await expect(page.locator('#chat-log .r2-msg--ai').last()).toHaveText(
    'AI is not switched on for your account yet. Ask the admin to turn on AI access for you.',
    { timeout: 12000 },
  );
  await page.locator('#ai-back').click();
  await expect(page.locator('#chat-modal')).not.toHaveClass(/\bopen\b/);
});

test('AI memory sheet lists and forgets notes', async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, { ...seed(), settings: { ...seed().settings, aiNotes: ['wakes at 7', 'bottle 1 litre'] } });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await toSettings(page);
  await openAdvanced(page);
  await page.locator('#set-mem-row').click();
  await expect(page.locator('#mem-modal .r2-note-row')).toHaveCount(2);
  await page.locator('#mem-clear').click();
  await expect(page.locator('#mem-clear')).toHaveText('Tap again');
  await page.locator('#mem-clear').click();
  await expect(page.locator('#mem-body p')).toContainText('Nothing yet.');
});

test('+ sheet Edit: pick tiles and order; it is saved and stays after a reload', async ({ page }) => {
  await start(page);
  await plus(page);
  // logging only: no Plans, Snippets or Forest; Medicines, Habits and Weight wait under More
  await expect(page.locator('#qa-tiles .qa-t')).toHaveCount(6);
  await expect(page.locator('#qa-more-row')).toContainText('Medicines, Habits, Weight');
  await page.locator('#qa-more-row').click();
  await expect(page.locator('#qa-more .qa-t[data-qa="weight"]')).toBeVisible();
  await page.locator('#qa-edit').click();
  const row = (id: string) => page.locator(`#qa-edit-list [data-qa-ed="${id}"]`);
  await row('weight').locator('.ds-switch').click();
  await row('weight').locator('.qa-ed-up').click();
  await row('weight').locator('.qa-ed-up').click();
  await page.locator('#qa-edit').click();
  await expect(page.locator('#qa-tiles .qa-t[data-qa="weight"]')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}').plusTiles?.shown?.includes('weight'),
      ),
    )
    .toBe(true);
  await page.reload();
  await plus(page);
  await expect(page.locator('#qa-tiles .qa-t')).toHaveCount(7);
  await expect(page.locator('#qa-more-row')).toContainText('Habits');
});
