import { expect, test, type Page } from '@playwright/test';
import { openFromPlus, openSignedIn } from './helpers';
import { FIXED_NOW } from './parity';
import { seed } from './seed-plans';

// Plans flows on the new app: write my own plan, add and tick steps, send a step to the to-dos, delete, AI hand-off.
async function start(page: Page, withPlans = true) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, seed(withPlans));
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
}
// the Plans, Forest and to-do strips are off Home since the Home restyle (old app PR #15): the + sheet opens them
const sheet = async (page: Page) => {
  await openFromPlus(page, 'plans');
  await expect(page.locator('#plan-modal')).toHaveClass(/\bopen\b/);
};

test('the Plans strip (drawn, though off Home today) shows the first active plan and its next step', async ({
  page,
}) => {
  await start(page);
  await expect(page.locator('#plan-strip .ps-main b')).toHaveText('2 plans · Gain 3 kg 25%');
  await expect(page.locator('#plan-strip .ps-main small')).toHaveText('Next: Add a banana shake after lunch');
});

test('writes my own plan, adds steps and completes it', async ({ page }) => {
  await start(page, false);
  await expect(page.locator('#plan-strip .ps-main small')).toHaveText('Plan a big goal with the AI');
  await sheet(page);
  await expect(page.locator('.pl-empty h3')).toHaveText('No plans yet');
  await page.locator('.pl-empty [data-act="mine"]').click();
  await page.locator('#pl-t').fill('Run 5 km');
  await page.locator('[data-act="create"]').click();
  await expect(page.locator('#pl-title')).toHaveText('Plan');
  for (const s of ['Run 1 km', 'Run 3 km']) {
    await page.locator('#pl-newstep').fill(s);
    await page.locator('#pl-newstep').press('Enter');
  }
  await expect(page.locator('.pl-step')).toHaveCount(2);
  await page.locator('.pl-step').nth(0).locator('[data-act="tog"]').click();
  await page.locator('.pl-step').nth(1).locator('[data-act="tog"]').click();
  await expect(page.locator('#toast')).toHaveText('Plan complete. Well done');
  await page.locator('#pl-back').click();
  await expect(page.locator('#pl-body h4')).toHaveText('Done');
});

test('a step goes to the to-dos, and the plan can be deleted with two taps', async ({ page }) => {
  await start(page);
  await sheet(page);
  await page.locator('.pl-card[data-plan="pl1"]').click();
  await page.locator('[data-sid="pl1c"] [data-act="todo"]').click();
  await expect(page.locator('#toast')).toHaveText('Added to your to-dos for tomorrow');
  await expect(page.locator('[data-sid="pl1c"] .pl-in')).toHaveText('In to-dos');
  await page.locator('[data-act="delplan"]').click();
  await expect(page.locator('[data-act="delplan"]')).toHaveText('Tap again');
  await page.locator('[data-act="delplan"]').click();
  await expect(page.locator('.ds-toast-msg').filter({ hasText: 'Plan deleted' })).toBeVisible();
  await expect(page.locator('.pl-card[data-plan="pl1"]')).toHaveCount(0);
  await page.locator('#pl-close').click();
  await openFromPlus(page, 'todo');
  await expect(page.locator('#td-list .td-row', { hasText: 'Weigh in on Sunday' })).toBeVisible();
});

test('Plan with AI opens the AI page in plan mode', async ({ page }) => {
  await start(page);
  await sheet(page);
  await page.locator('#pl-body [data-act="ai"]').click();
  await expect(page.locator('#plan-modal')).not.toHaveClass(/\bopen\b/);
  await expect(page.locator('#chat-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#chat-plan-btn')).toHaveAttribute('aria-pressed', 'true');
});

test('+ > Forest opens the forest with today picked', async ({ page }) => {
  await start(page);
  await openFromPlus(page, 'forest');
  await expect(page.locator('#fr-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#fr-modal .fr-c')).toHaveCount(56);
  await expect(page.locator('#fr-modal .fr-c.sel')).toHaveAttribute('data-k', '2026-12-12');
  await expect(page.locator('#fr-modal .fr-cap')).toContainText('Sat 12 Dec');
  await page.locator('#fr-modal [data-fr="close"]').click();
  await expect(page.locator('#fr-modal')).not.toHaveClass(/\bopen\b/);
});
