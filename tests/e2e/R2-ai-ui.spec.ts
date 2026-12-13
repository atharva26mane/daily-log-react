import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { seed } from './seed-add';

// The AI page, the + sheet, Add entry and What the AI remembers follow src/design/RULES.md:
// themes and light / dark, tap size, no cut-off labels, no emoji, one filled main button, reduced motion.
const NOW = new Date('2026-12-12T10:18:00');
const COMBOS: [string, string][] = [
  ['forest', 'light'],
  ['volcano', 'dark'],
  ['himalaya', 'light'],
];

async function start(page: Page, theme: string, mode: string, settings: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  const s = seed();
  await openSignedIn(page, {
    data: s.data,
    settings: { ...s.settings, ...settings },
    extra: { daily_log_theme_v1: theme, daily_log_ds_v1: JSON.stringify({ mode }) },
  });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
}
const openPlus = async (p: Page) => {
  await p.locator('#tabbar [data-tab="add"]').click();
  await expect(p.locator('#qa-modal.open .r2-ask')).toBeVisible();
};
const openAi = async (p: Page) => {
  await openPlus(p);
  await p.locator('#qa-ask .go').click();
  await expect(p.locator('#chat-modal.open #chat-input')).toBeVisible();
};

/** What the rules say about everything inside one sheet. */
async function checkRules(p: Page, root: string) {
  const r = await p.evaluate((sel) => {
    const box = document.querySelector(sel) as HTMLElement;
    const out = { small: [] as string[], cut: [] as string[], wide: false, emoji: false, primary: 0 };
    const vis = (e: Element) => {
      const b = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
    };
    box.querySelectorAll('button, input, select, a').forEach((e) => {
      if (!vis(e) || e.closest('[hidden], #ai-menu:not(.open)')) return;
      const b = e.getBoundingClientRect();
      // chips are 36 px high with an invisible 44 px tap area (kit), text fields are 44+ already
      const chip = e.classList.contains('ds-chip');
      if (b.height < (chip ? 36 : 44) - 0.5 || b.width < 44 - 0.5)
        out.small.push((e.id || e.className || e.tagName) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
    });
    box.querySelectorAll('*').forEach((e) => {
      if (!vis(e)) return;
      const cs = getComputedStyle(e);
      if (cs.textOverflow === 'ellipsis') out.cut.push(String(e.id || e.className));
    });
    out.wide = box.scrollWidth > box.clientWidth + 1;
    out.emoji = /\p{Extended_Pictographic}/u.test((box.textContent || '').replace(/[→×]/g, ''));
    out.primary = Array.from(box.querySelectorAll('.ds-btn--primary')).filter(vis).length;
    return out;
  }, root);
  expect(r.small, 'tap targets under 44 px').toEqual([]);
  expect(r.cut, 'labels cut with an ellipsis').toEqual([]);
  expect(r.wide, 'sideways scroll').toBe(false);
  expect(r.emoji, 'emoji in the text').toBe(false);
  return r;
}

const bg = (p: Page, sel: string) =>
  p.evaluate((s) => getComputedStyle(document.querySelector(s) as Element).backgroundColor, sel);
const token = (p: Page, name: string) =>
  p.evaluate((n) => {
    const d = document.createElement('div');
    d.style.background = 'var(' + n + ')';
    document.body.appendChild(d);
    const c = getComputedStyle(d).backgroundColor;
    d.remove();
    return c;
  }, name);

test.describe('R2: + sheet, Add entry, AI page, memory', () => {
  for (const [theme, mode] of COMBOS) {
    test(`+ sheet follows ${theme} ${mode} and the rules`, async ({ page }) => {
      await start(page, theme, mode);
      await openPlus(page);
      // the sheet is the page colour of the theme, not a fixed light grey
      expect(await bg(page, '#qa-modal .sheet')).toBe(await token(page, '--bg'));
      await checkRules(page, '#qa-modal .sheet');
      // Quick tiles and the categories are all there; the Ask AI send is the only filled button
      await expect(page.locator('#qa-modal .qa-t')).toHaveCount(8);
      expect(await page.locator('#qa-modal .ds-btn--primary').count()).toBe(0);
      await expect(page.locator('#qa-sig')).toContainText('Track signal');
    });

    test(`Add entry follows ${theme} ${mode} and has one main button`, async ({ page }) => {
      await start(page, theme, mode);
      await openPlus(page);
      await page.locator('#qa-modal .qa-t[data-qa="entry"]').click();
      await expect(page.locator('#entry-modal.open #entry-text-input')).toBeVisible();
      expect(await bg(page, '#entry-modal .sheet')).toBe(await token(page, '--bg'));
      const r = await checkRules(page, '#entry-modal .sheet');
      expect(r.primary).toBe(1);
      await expect(page.locator('#save-entry-btn')).toHaveClass(/ds-btn--primary/);
    });

    test(`AI page follows ${theme} ${mode}: page colour, cards, menu`, async ({ page }) => {
      await start(page, theme, mode, { aiAutoWater: false });
      await openAi(page);
      expect(await bg(page, '#chat-modal .sheet')).toBe(await token(page, '--bg'));
      await checkRules(page, '#chat-modal .sheet');
      await page.locator('#chat-input').fill('Drank 500 ml water');
      await page.locator('#chat-send-btn').click();
      await expect(page.locator('#chat-log .r2-card')).toBeVisible();
      // a card is the only surface in the answer: no card inside a card
      expect(await page.locator('#chat-log .r2-card .r2-card').count()).toBe(0);
      expect(await page.locator('#chat-log .r2-msg--ai .r2-msg--ai').count()).toBe(0);
      const r = await checkRules(page, '#chat-modal .sheet');
      expect(r.primary).toBe(0);
      // Add / Skip keep their data hooks and work
      await page.locator('#chat-log [data-act="add"]').click();
      await expect(page.locator('#chat-log .r2-state')).toHaveAttribute('data-v3', 'Saved');
      await page.locator('#ai-menu-btn').click();
      await expect(page.locator('#ai-menu.open')).toBeVisible();
      await expect(page.locator('#ai-menu button')).toHaveCount(3);
      await page.waitForTimeout(500); // the menu scales in; measure it at full size
      await checkRules(page, '#ai-menu');
    });
  }

  test('What the AI remembers uses the theme and keeps its buttons', async ({ page }) => {
    await start(page, 'volcano', 'dark', { aiNotes: ['wakes at 7', 'bottle 1 litre'] });
    await page.locator('.tab[data-tab="settings"]').click();
    await page.locator('#set-mem-row').click();
    await expect(page.locator('#mem-modal .r2-note-row')).toHaveCount(2);
    expect(await bg(page, '#mem-modal .sheet')).toBe(await token(page, '--bg'));
    const r = await checkRules(page, '#mem-modal .sheet');
    expect(r.primary).toBe(1);
    await page.locator('#mem-body [data-mdel="0"]').click();
    await expect(page.locator('#mem-modal .r2-note-row')).toHaveCount(1);
    await page.locator('#mem-close').click();
    await expect(page.locator('#mem-modal')).not.toHaveClass(/\bopen\b/);
  });

  test('plan mode: the Plan button is on after the menu turns it on, and off again', async ({ page }) => {
    await start(page, 'forest', 'light');
    await openAi(page);
    await expect(page.locator('#chat-plan-btn')).toHaveAttribute('aria-pressed', 'false');
    await page.locator('#ai-menu-btn').click();
    await page.locator('#ai-menu [data-v3="plan"]').click();
    await expect(page.locator('#chat-plan-btn')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#ai-menu-plan')).toHaveText('On');
    await page.locator('#chat-plan-btn').click();
    await expect(page.locator('#chat-plan-btn')).toHaveAttribute('aria-pressed', 'false');
  });

  test('reduced motion: nothing animates on the AI page', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await start(page, 'forest', 'light', { aiAutoWater: false });
    await openAi(page);
    await page.locator('#chat-input').fill('Drank 500 ml water');
    await page.locator('#chat-send-btn').click();
    await expect(page.locator('#chat-log .r2-card')).toBeVisible();
    const names = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#chat-log .r2-msg, #chat-log .r2-card, #chat-log .r2-w')).map(
        (e) => getComputedStyle(e).animationName,
      ),
    );
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(n).toBe('none');
  });
  test('AI settings has no "Look of the AI page" row (the page follows the app theme)', async ({ page }) => {
    await start(page, 'forest', 'light');
    await openAi(page);
    await page.locator('#ai-menu-btn').click();
    await page.locator('#ai-menu [data-v3="settings"]').click();
    await expect(page.locator('#ai-more')).toBeVisible();
    await expect(page.locator('#ai-more .ai-set-h', { hasText: 'Chat' })).toBeVisible();
    await expect(page.locator('#ai-more .ai-set-h', { hasText: 'Check-in cards' })).toBeVisible();
    await expect(page.locator('#ai-more .ai-set-h', { hasText: 'Look of the AI page' })).toHaveCount(0);
    await expect(page.locator('#ai-more [data-ai-look]')).toHaveCount(0);
  });
});
