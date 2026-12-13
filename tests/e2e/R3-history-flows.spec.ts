/// <reference lib="dom" />
// History and Insights built from the kit: the design rules (src/design/RULES.md) checked in the page, and the
// flows of the Insights sheet and the weekly sheet. Same seed and clock as history.spec.ts.
import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { FIXED_NOW } from './parity';
import { seed } from './seed-todos-history';

async function open(page: Page, theme = 'forest', mode = 'light') {
  const s = seed();
  await page.clock.setFixedTime(FIXED_NOW);
  await openSignedIn(page, {
    ...s,
    extra: { daily_log_theme_v1: theme, daily_log_ds_v1: JSON.stringify({ mode }) },
  });
  await page.locator('#tabbar .tab[data-tab="history"]').click();
  await expect(page.locator('#history-screen #p5-cal')).toBeVisible({ timeout: 15000 });
}

const COMBOS = [
  ['forest', 'light'],
  ['volcano', 'dark'],
  ['himalaya', 'light'],
] as const;

for (const [th, mode] of COMBOS)
  test(`History follows the rules in ${th} ${mode}`, async ({ page }) => {
    await open(page, th, mode);
    const r = await page.evaluate(() => {
      const root = document.querySelector('#history-screen') as HTMLElement;
      const vis = (e: Element) => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && b.height > 0;
      };
      const small: string[] = [];
      root.querySelectorAll('button, input, select').forEach((e) => {
        if (!vis(e) || (e as HTMLButtonElement).disabled) return;
        const b = e.getBoundingClientRect();
        if (b.width < 43.5 || b.height < 43.5)
          small.push((e.id || e.className) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
      });
      const clipped: string[] = [];
      root.querySelectorAll('*').forEach((e) => {
        const el = e as HTMLElement;
        if (!vis(el)) return;
        const cs = getComputedStyle(el);
        if (cs.textOverflow === 'ellipsis') clipped.push('ellipsis ' + el.className);
        if (
          el.children.length === 0 &&
          el.textContent &&
          el.scrollWidth > el.clientWidth + 1 &&
          cs.display !== 'inline'
        )
          clipped.push('wide ' + el.className + ' ' + el.textContent.slice(0, 20));
      });
      return {
        small,
        clipped,
        primary: Array.from(root.querySelectorAll('.ds-btn--primary')).filter(vis).length,
        nested: root.querySelectorAll('.ds-card .ds-card').length,
        pageW: document.documentElement.scrollWidth,
        emoji: /\p{Extended_Pictographic}/u.test(root.textContent || ''),
        // category dots take their colour from the data (--c), everything else must not carry a raw colour
        raw: Array.from(root.querySelectorAll('[style]')).filter((e) =>
          /#[0-9a-f]{3,6}\b|rgba?\(/i.test((e.getAttribute('style') || '').replace(/--c:[^;]*;?/g, '')),
        ).length,
      };
    });
    expect(r.small).toEqual([]);
    expect(r.clipped).toEqual([]);
    expect(r.primary).toBe(1);
    expect(r.nested).toBe(0);
    expect(r.pageW).toBeLessThanOrEqual(390);
    expect(r.emoji).toBe(false);
    expect(r.raw).toBe(0);
  });

test('calendar day pick animates and keeps working with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.locator('#p5-cal [data-nav="-1"]').click();
  await expect(page.locator('#p5-cal .hist-grid')).toHaveCSS('animation-name', 'none');
  await page.locator('#p5-cal [data-k="2026-11-20"]').click();
  await expect(page.locator('#p5-day .ds-h3')).toHaveText('Friday 20 Nov 2026');
});

test('a tap on a day while the calendar is open picks it, a second tap hides the day', async ({ page }) => {
  await open(page);
  await page.locator('#p5-cal [data-k="2026-12-10"]').click();
  await expect(page.locator('#p5-day .ds-h3')).toHaveText('Thursday 10 Dec 2026');
  await page.locator('#p5-cal [data-k="2026-12-10"]').click();
  await expect(page.locator('#p5-day')).toBeHidden();
});

test('Insights sheet: stats, trend switch, a bar opens its day, copy gives a toast', async ({ page }) => {
  await open(page);
  await page.locator('#tabbar .tab[data-tab="settings"]').click();
  await page.locator('.sq-tile[data-go="open-insights-btn"]').click();
  await expect(page.locator('#insights-modal.open #ins-stats .ix-stat')).toHaveCount(4);
  await expect(page.locator('#ins-chart .ix-col')).toHaveCount(7);
  await expect(page.locator('#ins-heat .ix-cell')).toHaveCount(35);
  await page.locator('#tr-seg').getByText('Sleep', { exact: true }).click();
  await expect(page.locator('#tr-seg [aria-checked="true"]')).toHaveText('Sleep');
  await expect(page.locator('#tr-box .ixt-top b')).toBeVisible();
  await expect(page.locator('#insights-modal .ds-btn--primary')).toHaveCount(1);
  await page.locator('#ins-copy-week').click();
  await expect(page.locator('.toast, .ds-toast, #toast').first()).toBeVisible();
  await page.locator('#ins-chart .ix-col').first().click();
  await expect(page.locator('#insights-modal')).not.toHaveClass(/\bopen\b/);
});

test('weekly sheet: this week / last week, copy, done', async ({ page }) => {
  await open(page);
  await page.locator('#wk-hist [data-wk="open"]').click();
  await expect(page.locator('#wk-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#wk-seg [aria-checked="true"]')).toHaveText('This week');
  await expect(page.locator('#wk-modal .wks-grid > div')).toHaveCount(4);
  await page.locator('#wk-seg').getByText('Last week', { exact: true }).click();
  await expect(page.locator('#wk-modal .wks-range')).toHaveText('Mon 30 Nov to Sun 6 Dec');
  await page.locator('#wk-modal [data-wk="copy"]').click();
  await expect(page.locator('.toast, .ds-toast, #toast').first()).toBeVisible();
  await page.locator('#wk-modal [data-wk="close"]').click();
  await expect(page.locator('#wk-modal')).not.toHaveClass(/\bopen\b/);
});
