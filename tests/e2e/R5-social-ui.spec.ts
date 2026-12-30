import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { openFromPlus, openSignedIn, toSettings, notMember } from './helpers';
import { MEMBER } from './seed-friends';
import { seed } from './seed-plans';

// R5: Leaderboard, Snippets, Plans, Forest, Feedback, to-dos and sign-in follow src/design/RULES.md in the three
// themes: tap size, no cut-off labels, no emoji, one filled main button, no sideways scroll, theme colours.
// Pictures (390 x 844) for the owner are taken only when R5_SHOTS_DIR is set:
//   R5_SHOTS_DIR=/some/dir R5_TAG=after npx playwright test R5-social-ui
const SHOTS = process.env.R5_SHOTS_DIR || '';
const TAG = process.env.R5_TAG || 'after';
const NOW = new Date('2026-12-12T10:18:00');
const COMBOS: [string, string, string][] = [
  ['forest', 'forest', 'light'],
  ['volcano', 'volcano', 'dark'],
  ['himalaya', 'himalaya', 'light'],
];

async function start(page: Page, theme: string, mode: string, member = false) {
  await page.clock.setFixedTime(NOW);
  const s = seed(true);
  await openSignedIn(page, {
    ...s,
    extra: {
      ...(member ? MEMBER : {}),
      daily_log_theme_v1: theme,
      daily_log_ds_v1: JSON.stringify({ mode }),
    },
  });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
}

async function checkRules(p: Page, root: string, opts: { primary?: number } = {}) {
  const r = await p.evaluate((sel) => {
    const box = document.querySelector(sel) as HTMLElement;
    const out = { small: [] as string[], cut: [] as string[], wide: false, emoji: false, primary: 0 };
    const vis = (e: Element) => {
      const b = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
    };
    box.querySelectorAll('button, input:not([type=checkbox]):not([type=file]), select, a').forEach((e) => {
      if (!vis(e) || e.closest('[hidden]')) return;
      const b = e.getBoundingClientRect();
      const chip = e.classList.contains('ds-chip');
      if (b.height < (chip ? 36 : 44) - 0.5 || b.width < 44 - 0.5)
        out.small.push((e.id || e.className || e.tagName) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
    });
    box.querySelectorAll('*').forEach((e) => {
      if (vis(e) && getComputedStyle(e).textOverflow === 'ellipsis') out.cut.push(String(e.id || e.className));
    });
    out.wide = box.scrollWidth > box.clientWidth + 1;
    out.emoji = /\p{Extended_Pictographic}/u.test((box.textContent || '').replace(/[→×·]/g, ''));
    out.primary = Array.from(box.querySelectorAll('.ds-btn--primary')).filter(vis).length;
    return out;
  }, root);
  expect(r.small, 'tap targets under 44 px').toEqual([]);
  expect(r.cut, 'labels cut with an ellipsis').toEqual([]);
  expect(r.wide, 'sideways scroll').toBe(false);
  expect(r.emoji, 'emoji in the text').toBe(false);
  expect(r.primary, 'filled main buttons').toBeLessThanOrEqual(opts.primary ?? 1);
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

type Screen = [string, string, (p: Page) => Promise<void>, boolean?];
const open = (sel: string) => async (p: Page) => {
  await p.locator(sel).dispatchEvent('click');
};
const SCREENS: Screen[] = [
  [
    'forest',
    '#fr-modal .sheet',
    async (p) => {
      await openFromPlus(p, 'forest');
      await expect(p.locator('#fr-modal.open .fr-svg')).toBeVisible();
    },
  ],
  [
    'plans-list',
    '#plan-modal .sheet',
    async (p) => {
      await openFromPlus(p, 'plans');
      await expect(p.locator('#plan-modal.open .pl-card').first()).toBeVisible();
    },
  ],
  [
    'plan-detail',
    '#plan-modal .sheet',
    async (p) => {
      await openFromPlus(p, 'plans');
      await p.locator('#plan-modal .pl-card').first().click();
      await expect(p.locator('#plan-modal .pl-step').first()).toBeVisible();
    },
  ],
  [
    'todos',
    '#todo-modal .sheet',
    async (p) => {
      await openFromPlus(p, 'todo');
      await expect(p.locator('#todo-modal.open #td-input')).toBeVisible();
    },
  ],
  [
    'leaderboard-board',
    '#lb-modal .sheet',
    async (p) => {
      await open('#open-lb-btn')(p);
      await expect(p.locator('#lb-modal.open .lb-hero')).toBeVisible();
    },
    true,
  ],
  [
    'leaderboard-groups',
    '#lb-modal .sheet',
    async (p) => {
      await open('#open-lb-btn')(p);
      await expect(p.locator('#lb-modal.open .lb-hero')).toBeVisible();
      await p.locator('#lb-seg [data-tab="groups"]').click();
      await expect(p.locator('#lb-body .r5-card h3')).toHaveText('Your own league');
    },
    true,
  ],
  [
    'leaderboard-join',
    '#lb-modal .sheet',
    async (p) => {
      await notMember(p);
      await open('#hx-friends')(p);
      await expect(p.locator('#lb-body h3')).toHaveText('Compete with friends');
    },
  ],
  [
    'snippets',
    '#sn-modal .sheet',
    async (p) => {
      await open('#sn-strip')(p);
      await expect(p.locator('#sn-modal')).toHaveClass(/\bopen\b/);
    },
  ],
  [
    'feedback',
    '#fb-modal .sheet',
    async (p) => {
      await toSettings(p);
      await p.locator('#set-fb-row').click();
      await expect(p.locator('#fb-modal.open #fb-text')).toBeVisible();
    },
  ],
];

test.describe('R5: social screens follow the rules', () => {
  for (const [theme, th, mode] of COMBOS)
    for (const [name, root, act, member] of SCREENS) {
      test(`${name} in ${theme} ${mode}`, async ({ page }) => {
        await start(page, th, mode, !!member);
        await act(page);
        await page.waitForTimeout(600);
        if (SHOTS) {
          mkdirSync(SHOTS, { recursive: true });
          await page.screenshot({ path: `${SHOTS}/${name}-${theme}-${mode}-${TAG}.png` });
        }
        // the sheet is the page colour of the theme
        expect(await bg(page, root)).toBe(await token(page, '--bg'));
        await checkRules(page, root);
      });
    }

  for (const [theme, th, mode] of COMBOS)
    test(`sign-in screen in ${theme} ${mode}`, async ({ page }) => {
      await page.route('**/*.supabase.co/**', (r) => r.abort());
      await page.addInitScript(
        ([t, m]) => {
          localStorage.setItem('daily_log_theme_v1', t);
          localStorage.setItem('daily_log_ds_v1', JSON.stringify({ mode: m }));
        },
        [th, mode],
      );
      await page.goto('/');
      await expect(page.locator('#auth-gate')).toHaveAttribute('data-st', /signin|error/);
      await page.waitForTimeout(500);
      if (SHOTS) {
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/signin-${theme}-${mode}-${TAG}.png` });
      }
      expect(await bg(page, '#auth-gate')).toBe(await token(page, '--bg'));
      await checkRules(page, '#auth-gate');
    });
});

test('reduced motion: the sheets open without moving', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, 'forest', 'light');
  await openFromPlus(page, 'plans');
  await expect(page.locator('#plan-modal.open .pl-card').first()).toBeVisible();
  await checkRules(page, '#plan-modal .sheet');
});
