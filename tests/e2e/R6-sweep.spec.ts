/// <reference lib="dom" />
// R6 sweep (report only, no assertions): opens every tab and the main sheets in Forest, Volcano and Himalaya, light and
// dark, at 390 x 844, and writes what still breaks src/design/RULES.md to <R6_OUT>/sweep/<screen>-<theme>-<mode>.json:
// small taps, cut-off text (ellipsis), sideways scroll, emojis, raw colours in style attributes, old-style classes,
// nested cards, lower-case headings ending with a full stop, more than one filled main button.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { FIXED_NOW } from './parity';
import { openFromPlus, openSignedIn, toSettings } from './helpers';
import { LOCK_KEY, lockValue } from './seed-lock';
import { seedFirstRun } from './seed-plans';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

const OUT = (process.env.R6_OUT || 'test-results/r6') + '/sweep';
const THEMES = ['forest', 'volcano', 'himalaya'];
const MODES = ['light', 'dark'];

async function start(page: Page, th: string, mode: string, settings: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, {
    data: seedData(),
    settings: seedSettings(settings),
    extra: {
      dl_wp2_ci_skip: TODAY,
      daily_log_tip_pour: '1',
      daily_log_morning_v1: TODAY,
      daily_log_theme_v1: th,
      daily_log_ds_v1: JSON.stringify({ mode }),
    },
  });
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(500);
}
const tab = (name: string) => async (p: Page) => {
  if (name === 'settings') await toSettings(p);
  else await p.locator(`#tabbar .tab[data-tab="${name}"]`).click();
  await p.waitForTimeout(900);
};
const viaSettings = (row: string, ready: string) => async (p: Page) => {
  await tab('settings')(p);
  await p.locator(row).click();
  await expect(p.locator(ready)).toBeVisible();
};

const SCREENS: [string, string, (p: Page) => Promise<void>][] = [
  ['home', '#main-screen', async () => {}],
  ['water', '#main-screen', tab('water')],
  ['history', '#history-screen', tab('history')],
  ['settings', '#settings-modal', tab('settings')],
  [
    'add',
    '#qa-modal .sheet',
    async (p) => {
      await p.locator('#tabbar [data-tab="add"]').click();
      await expect(p.locator('#qa-modal .sheet')).toBeVisible();
    },
  ],
  ...(['entry', 'todo', 'reminder', 'checkin', 'plans', 'snippets', 'forest'] as const).map(
    (t) =>
      [
        'tile-' + t,
        '.overlay.open .sheet',
        async (p: Page) => {
          await openFromPlus(p, t);
          await p.waitForTimeout(900);
        },
      ] as [string, string, (p: Page) => Promise<void>],
  ),
  ['set-water-sizes', '#ws-modal .sheet', viaSettings('#set-wsz-row', '#ws-modal.open')],
  ['set-categories', '.overlay.open .sheet', viaSettings('#set-cats-row', '.overlay.open .sheet')],
  ['set-reminders', '.overlay.open .sheet', viaSettings('#set-rem-row', '.overlay.open .sheet')],
  ['set-lock', '.overlay.open .sheet', viaSettings('#set-lock-row', '.overlay.open .sheet')],
  ['set-theme', '.overlay.open .sheet', viaSettings('#set-theme-row', '.overlay.open .sheet')],
  ['set-backup', '.overlay.open .sheet', viaSettings('#set-backup-row', '.overlay.open .sheet')],
  ['set-ai', '.overlay.open .sheet', viaSettings('#set-ai-row', '.overlay.open .sheet')],
  ['set-feedback', '.overlay.open .sheet', viaSettings('#set-fb-row', '.overlay.open .sheet')],
  ['set-leaderboard', '.overlay.open .sheet', viaSettings('#set-lb-row', '.overlay.open .sheet')],
  [
    'insights',
    '#insights-modal .sheet',
    async (p) => {
      await tab('settings')(p);
      await p.locator('.sq-tile[data-go="open-insights-btn"]').click();
      await expect(p.locator('#insights-modal.open #ins-stats')).toBeVisible({ timeout: 15000 });
    },
  ],
];

async function audit(p: Page, root: string) {
  return p.evaluate((sel) => {
    const box = (document.querySelector(sel) || document.body) as HTMLElement;
    const f: Record<string, string[]> = {
      small: [],
      cut: [],
      emoji: [],
      rawColour: [],
      oldClass: [],
      nestedCard: [],
      lowerHeading: [],
    };
    const vis = (e: Element) => {
      const b = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
    };
    const name = (e: Element) =>
      (e.id ? '#' + e.id : e.closest('[id]')?.id ? 'in#' + e.closest('[id]')?.id : '') +
      '.' +
      String(e.className || e.tagName).replace(/\s+/g, '.');
    box.querySelectorAll('button, input:not([type=checkbox]):not([type=file]), select, a').forEach((e) => {
      if (!vis(e) || e.closest('[hidden]')) return;
      const b = e.getBoundingClientRect();
      if (e.matches('.ds-seg button') && e.parentElement!.getBoundingClientRect().height >= 43.5) return;
      if (b.height < 43.5 || b.width < 43.5)
        f.small.push(
          name(e) +
            " '" +
            (e.textContent || '').trim().slice(0, 20) +
            "' " +
            Math.round(b.width) +
            'x' +
            Math.round(b.height),
        );
    });
    box.querySelectorAll('*').forEach((e) => {
      if (!vis(e)) return;
      if (getComputedStyle(e).textOverflow === 'ellipsis') f.cut.push(name(e));
      const st = e.getAttribute('style') || '';
      if (/#[0-9a-f]{3,8}\b|rgba?\(/i.test(st) && !(e instanceof SVGElement))
        f.rawColour.push(name(e) + ' ' + st.slice(0, 60));
      if (e.matches('.ds-card, .ds-group-body') && e.parentElement?.closest('.ds-card, .ds-group-body'))
        f.nestedCard.push(name(e));
      if (e.matches('h1,h2,h3,h4,.ds-h1,.ds-h2,.ds-h3,.sheet-title')) {
        const t = (e.textContent || '').trim();
        if (/^[a-z]/.test(t) && /\.$/.test(t)) f.lowerHeading.push(t);
      }
    });
    f.emoji = /\p{Extended_Pictographic}/u.test((box.textContent || '').replace(/[→×·]/g, '')) ? ['yes'] : [];
    const OLD =
      '.set-row, .set-group, .set-input, .lb-btn, .lb-card, .lb-field, .chat-head, .pl-link, .seg, .stepper, .switch, .set-note';
    box.querySelectorAll(OLD).forEach((e) => vis(e) && f.oldClass.push(name(e)));
    const out: Record<string, unknown> = { ...f };
    out.wide = box.scrollWidth > box.clientWidth + 1;
    out.primary = Array.from(box.querySelectorAll('.ds-btn--primary')).filter(vis).length;
    return out;
  }, root);
}

for (const th of THEMES)
  for (const mode of MODES)
    for (const [name, root, go] of SCREENS)
      test(`sweep ${name} ${th} ${mode}`, async ({ page }) => {
        test.setTimeout(60_000);
        page.on('dialog', (d) => void d.dismiss());
        await start(page, th, mode);
        let err = '';
        try {
          await go(page);
        } catch (e) {
          err = String(e).slice(0, 200);
        }
        const r = err ? { error: err } : await audit(page, root);
        mkdirSync(OUT, { recursive: true });
        writeFileSync(`${OUT}/${name}-${th}-${mode}.json`, JSON.stringify(r));
      });

// Screens that start differently: first run (onboarding), locked, signed out, the kit gallery.
const theme = (th: string, mode: string) => ({
  daily_log_theme_v1: th,
  daily_log_ds_v1: JSON.stringify({ mode }),
});
const SPECIAL: [string, string, (p: Page, th: string, mode: string) => Promise<void>][] = [
  [
    'onboarding',
    '#onb',
    async (p, th, mode) => {
      const s = seedFirstRun();
      await p.clock.setFixedTime(FIXED_NOW);
      await openSignedIn(p, { ...s, extra: theme(th, mode) });
      await expect(p.locator('#onb')).toBeVisible({ timeout: 15000 });
      await p.waitForTimeout(800);
    },
  ],
  [
    'lock',
    '#lock-screen',
    async (p, th, mode) => {
      await p.clock.setFixedTime(FIXED_NOW);
      await openSignedIn(p, {
        data: seedData(),
        settings: seedSettings(),
        extra: { [LOCK_KEY]: lockValue(), ...theme(th, mode) },
      });
      await expect(p.locator('#lock-screen')).toBeVisible({ timeout: 15000 });
      await p.waitForTimeout(800);
    },
  ],
  [
    'signin',
    '#auth-gate',
    async (p, th, mode) => {
      await p.route('**/*.supabase.co/**', (r) => r.abort());
      await p.addInitScript(
        ([t, m]) => {
          localStorage.setItem('daily_log_theme_v1', t);
          localStorage.setItem('daily_log_ds_v1', JSON.stringify({ mode: m }));
        },
        [th, mode],
      );
      await p.goto('/');
      await expect(p.locator('#auth-gate')).toHaveAttribute('data-st', /signin|error/);
      await p.waitForTimeout(500);
    },
  ],
  [
    'gallery',
    '#gallery',
    async (p, th, mode) => {
      await start(p, th, mode);
      await toSettings(p);
      const ver = p.locator('#app-build');
      await ver.scrollIntoViewIfNeeded();
      for (let i = 0; i < 5; i++) await ver.click();
      await expect(p.locator('#gallery')).toBeVisible({ timeout: 15000 });
      await p.waitForTimeout(900);
    },
  ],
];
for (const th of THEMES)
  for (const mode of MODES)
    for (const [name, root, go] of SPECIAL)
      test(`sweep ${name} ${th} ${mode}`, async ({ page }) => {
        test.setTimeout(60_000);
        let err = '';
        try {
          await go(page, th, mode);
        } catch (e) {
          err = String(e).slice(0, 200);
        }
        const r = err ? { error: err } : await audit(page, root);
        mkdirSync(OUT, { recursive: true });
        writeFileSync(`${OUT}/${name}-${th}-${mode}.json`, JSON.stringify(r));
      });
