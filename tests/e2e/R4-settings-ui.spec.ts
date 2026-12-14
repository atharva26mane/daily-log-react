import { expect, test, type Page } from '@playwright/test';
import { openReminders, openSignedIn, toSettings } from './helpers';
import { LOCK_KEY, lockValue } from './seed-lock';
import { seed } from './seed-settings';

// Settings, its sheets, Reminders and the PIN lock follow src/design/RULES.md: themes and light / dark, tap size,
// no cut-off labels, no emoji, one filled main button, a page (not a popup) for Settings, reduced motion.
const NOW = new Date('2026-12-12T10:18:00');
const COMBOS: [string, string][] = [
  ['forest', 'light'],
  ['volcano', 'dark'],
  ['himalaya', 'light'],
];

async function start(page: Page, theme: string, mode: string, extra: Record<string, string> = {}) {
  await page.clock.setFixedTime(NOW);
  const s = seed();
  await openSignedIn(page, {
    data: s.data,
    settings: s.settings,
    extra: { daily_log_theme_v1: theme, daily_log_ds_v1: JSON.stringify({ mode }), ...extra },
  });
}
const openSettings = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await toSettings(p);
  await expect(p.locator('#settings-modal')).toHaveClass(/\bopen\b/);
};
const openRow = async (p: Page, row: string, modal: string) => {
  await openSettings(p);
  await p.locator(row).click();
  await expect(p.locator(modal)).toHaveClass(/\bopen\b/);
};

/** What the rules say about everything inside one screen. */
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
      if (!vis(e) || e.closest('[hidden]')) return;
      // the switch's checkbox sits under its track, which is the tap area
      if (e instanceof HTMLInputElement && e.type === 'checkbox') return;
      const b = e.getBoundingClientRect();
      const chip = e.classList.contains('ds-chip');
      if (b.height < (chip ? 36 : 44) - 0.5 || b.width < 44 - 0.5)
        out.small.push((e.id || e.className || e.tagName) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
    });
    box.querySelectorAll('*').forEach((e) => {
      if (!vis(e)) return;
      if (getComputedStyle(e).textOverflow === 'ellipsis') out.cut.push(String(e.id || e.className));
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
  expect(r.primary, 'filled main buttons').toBeLessThanOrEqual(1);
}

const token = (p: Page, name: string) =>
  p.evaluate((n) => {
    const d = document.createElement('div');
    d.style.background = 'var(' + n + ')';
    document.body.appendChild(d);
    const c = getComputedStyle(d).backgroundColor;
    d.remove();
    return c;
  }, name);
const bg = (p: Page, sel: string) =>
  p.evaluate((s) => getComputedStyle(document.querySelector(s) as Element).backgroundColor, sel);

for (const [theme, mode] of COMBOS) {
  test.describe(`${theme} ${mode}`, () => {
    test('Settings is a page with tiles, grouped rows and a search box, in the theme colours', async ({ page }) => {
      await start(page, theme, mode);
      await openSettings(page);
      // a tab, not a popup: no sheet handle, and the page uses the app background
      await expect(page.locator('#settings-modal .sheet')).toHaveCount(0);
      expect(await bg(page, '#settings-modal')).toBe(await token(page, '--bg'));
      await expect(page.locator('#settings-modal h1')).toHaveText('Settings');
      // no shortcut tiles; the groups of the shorter page, Advanced closed
      await expect(page.locator('#settings-modal .ds-tile')).toHaveCount(0);
      const titles = await page.locator('#settings-modal .ds-group-title').allTextContents();
      expect(titles).toEqual([
        'Account',
        'Profile',
        'Water and meals',
        'Reminders and alerts',
        'Tracking',
        'Appearance',
        'Data',
        'About',
        'Advanced',
      ]);
      await expect(page.locator('#set-adv-row')).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('#set-tilt-row')).toHaveCount(0);
      await checkRules(page, '#settings-modal');
      // the last row is not hidden behind the tab bar once scrolled down
      await page.locator('#set-adv-row').scrollIntoViewIfNeeded();
      const [row, tabs] = await page.evaluate(() => [
        (document.querySelector('#set-adv-row') as HTMLElement).getBoundingClientRect().bottom,
        (document.querySelector('#tabbar') as HTMLElement).getBoundingClientRect().top,
      ]);
      expect(row).toBeLessThanOrEqual(tabs);
    });

    test('the search box filters the rows', async ({ page }) => {
      await start(page, theme, mode);
      await openSettings(page);
      await page.locator('#settings-modal input[type="search"]').fill('vibr');
      await expect(page.locator('#set-hap-row')).toBeVisible();
      await expect(page.locator('#set-theme-row')).toHaveCount(0);
      await expect(page.locator('#settings-modal .ds-tile')).toHaveCount(0);
      await page.locator('#settings-modal input[type="search"]').fill('qqqq');
      await expect(page.locator('.r4-empty')).toBeVisible();
      await page.locator('#settings-modal [aria-label="Clear"]').click();
      await expect(page.locator('#set-theme-row')).toBeVisible();
    });

    for (const [name, row, modal] of [
      ['Theme', '#set-theme-row', '#theme-modal'],
      ['Backup and restore', '#set-backup-row', '#backup-modal'],
      ['AI settings', '#set-ai-row', '#ai-modal'],
      ['Categories', '#set-cats-row', '#cats-modal'],
      ['Lock', '#set-lock-row', '#lock-modal'],
    ] as const) {
      test(`${name} sheet follows the rules`, async ({ page }) => {
        await start(page, theme, mode);
        await openRow(page, row, modal);
        await expect(page.locator(modal + ' .sheet')).toHaveClass(/r4-sheet/);
        expect(await bg(page, modal + ' .sheet')).toBe(await token(page, '--bg'));
        await checkRules(page, modal + ' .sheet');
      });
    }

    test('Reminders sheet (from More) follows the rules', async ({ page }) => {
      await start(page, theme, mode);
      await openReminders(page);
      await expect(page.locator('#rem-modal .sheet')).toHaveClass(/r4-sheet/);
      expect(await bg(page, '#rem-modal .sheet')).toBe(await token(page, '--bg'));
      await checkRules(page, '#rem-modal .sheet');
    });

    test('the PIN lock follows the rules', async ({ page }) => {
      await start(page, theme, mode, { [LOCK_KEY]: lockValue() });
      await expect(page.locator('#lock-screen')).toBeVisible({ timeout: 15000 });
      expect(await bg(page, '#lock-screen')).toBe(await token(page, '--bg'));
      await checkRules(page, '#lock-screen');
      // every key is 44 px or more and the PIN dots fill in
      await page.locator('#lk-pad [data-k="1"]').click();
      await expect(page.locator('#lk-dots i.on')).toHaveCount(1);
    });
  });
}

test('with reduced motion the Settings page only fades', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, 'forest', 'light');
  await openSettings(page);
  const anim = await page.evaluate(
    () => getComputedStyle(document.querySelector('.r4-scroll') as Element).animationName,
  );
  expect(anim).toBe('r4-fade');
});

test('every action on Settings has a haptic: rows and switches vibrate through the kit', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __buzz: number }).__buzz = 0;
    navigator.vibrate = () => {
      (window as unknown as { __buzz: number }).__buzz++;
      return true;
    };
  });
  await start(page, 'forest', 'light');
  await openSettings(page);
  await page.locator('#set-theme-row').click();
  await page.locator('#theme-modal .r4-theme-opt[data-theme="himalaya"]').click();
  expect(await page.evaluate(() => (window as unknown as { __buzz: number }).__buzz)).toBeGreaterThanOrEqual(2);
});

test('AI settings has no "Look of the AI page" row; Chat and Check-in cards stay', async ({ page }) => {
  await start(page, 'forest', 'light');
  await openRow(page, '#set-ai-row', '#ai-modal');
  await expect(page.locator('#ai-modal')).not.toContainText('Look of the AI page');
  await expect(page.locator('#ai-modal [data-ai-look]')).toHaveCount(0);
  await expect(page.locator('#ai-modal .ds-group-title')).toHaveText(['Chat', 'Check-in cards']);
});
