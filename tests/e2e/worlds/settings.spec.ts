import { expect, test, type Page } from '@playwright/test';
import { toSettings } from '../helpers';
import { openWorld, SEEDS, WORLDS } from './seed';

// Settings in the living worlds: the switch to the previous design and back, the world picker, the notice.
const ls = (page: Page, k: string) => page.evaluate((x) => localStorage.getItem(x), k);
const html = (page: Page) => page.locator('html');
const NAMES = {
  forest: 'Forest to Shore',
  volcano: 'Volcano to Foundry',
  himalaya: 'Stars to Rooftop',
  ocean: 'Ocean Depth',
  monsoon: 'Monsoon Ghats',
};
async function open(page: Page, world: (typeof WORLDS)[number] = 'forest', extra: Record<string, string> = {}) {
  await openWorld(page, world, 'normal', extra);
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
}
async function settings(page: Page) {
  await toSettings(page);
  await expect(page.locator('#set-design-row')).toBeVisible();
}
const home = (page: Page) => page.locator('#tabbar [data-tab="home"]').click();

test('previous design and back: at once, survives a reload, the diary is untouched', async ({ page }) => {
  await open(page, 'ocean');
  await expect(page.locator('#world')).toBeVisible();
  let loads = 0;
  page.on('load', () => loads++);
  const diary = await ls(page, 'daily_log_data_v1');
  await settings(page);
  await page.locator('[data-design="classic"]').click();
  await expect(html(page)).toHaveAttribute('data-look', 'classic');
  await expect(page.locator('#set-theme-val')).toHaveText('Forest');
  await home(page);
  await expect(page.locator('#hx .hx-hero')).toBeVisible();
  await expect(page.locator('#world')).toHaveCount(0);
  expect(loads).toBe(0);
  await page.reload();
  await expect(page.locator('#hx .hx-hero')).toBeVisible({ timeout: 15000 });
  await settings(page);
  await page.locator('[data-design="worlds"]').click();
  await expect(html(page)).toHaveAttribute('data-world', 'ocean');
  await expect(page.locator('#set-theme-val')).toHaveText('Ocean Depth');
  await home(page);
  await expect(page.locator('#world')).toBeVisible();
  await expect(page.locator('#hx .hx-hero')).toHaveCount(0);
  expect(loads).toBe(1);
  expect(JSON.parse((await ls(page, 'daily_log_data_v1'))!)).toEqual(JSON.parse(diary!));
  const s = JSON.parse((await ls(page, 'daily_log_settings_v1'))!);
  expect(s.todos).toEqual(SEEDS.normal.settings.todos);
  expect(s.waterTarget).toBe(2500);
});

test('the picker goes to each world at once, and the choice survives a reload', async ({ page }) => {
  await open(page);
  await settings(page);
  for (const w of ['volcano', 'himalaya', 'ocean', 'monsoon', 'forest', 'monsoon'] as const) {
    await page.locator('#set-theme-row').click();
    await expect(page.locator('.wpk-b')).toHaveCount(5);
    await expect(page.locator('.wpk-b[aria-pressed="true"]')).toHaveCount(1);
    await page.locator(`.wpk-b[data-theme="${w}"]`).click();
    await expect(page.locator('#theme-modal')).not.toHaveClass(/\bopen\b/);
    await expect(html(page)).toHaveAttribute('data-world', w);
    await expect(page.locator('#set-theme-val')).toHaveText(NAMES[w]);
  }
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-world', 'monsoon');
  await settings(page);
  await page.locator('#set-theme-row').click();
  await expect(page.locator('.wpk-b[aria-pressed="true"]')).toHaveAttribute('data-theme', 'monsoon');
  // Close stays in reach at the bottom of the list
  await page.locator('.wpk-b[data-theme="volcano"]').scrollIntoViewIfNeeded();
  await page.locator('#theme-close-btn').click();
  await expect(page.locator('#theme-modal')).not.toHaveClass(/\bopen\b/);
});

test('the search finds the switch, and nothing hides behind the tab bar', async ({ page }) => {
  await open(page);
  await settings(page);
  for (const q of ['old', 'previous', 'classic', 'design', 'look']) {
    await page.locator('.r4-search input').fill(q);
    await expect(page.locator('#set-design-row')).toBeVisible();
  }
  await page.locator('.r4-search input').fill('');
  const r = await page.evaluate(() => {
    const sc = document.querySelector('#settings-modal .r4-scroll') as HTMLElement;
    sc.scrollTop = 99999;
    const last = Array.from(sc.querySelectorAll('.ds-set-row')).at(-1)!.getBoundingClientRect().bottom;
    return {
      page: document.querySelector('#settings-modal')!.getBoundingClientRect().bottom,
      gap: document.querySelector('.ds-tabbar-in')!.getBoundingClientRect().top - last,
      wide: sc.scrollWidth - sc.clientWidth,
    };
  });
  expect(r.page).toBe(844);
  expect(r.gap).toBeGreaterThan(0);
  expect(r.wide).toBe(0);
});

test('a world that crashes: the previous design shows, New worlds in Settings brings it back', async ({ page }) => {
  // the scene's own size reading fails while __boom is on
  await page.addInitScript(() => {
    const w = window as unknown as { __boom: boolean };
    w.__boom = true;
    const get =
      Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth') ||
      Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')!;
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get(this: HTMLElement) {
        if (w.__boom && this.id === 'world') throw new Error('test: the world broke');
        return get.get!.call(this);
      },
    });
  });
  await open(page, 'volcano');
  await expect(html(page)).toHaveAttribute('data-look', 'classic', { timeout: 15000 });
  await expect(page.locator('#hx .hx-hero')).toBeVisible();
  expect(await ls(page, 'daily_log_look_v1')).toBe('worlds');
  await settings(page);
  await expect(page.locator('#set-design-note')).toContainText('had a problem');
  await page.evaluate(() => {
    (window as unknown as { __boom: boolean }).__boom = false;
  });
  await page.locator('[data-design="worlds"]').click();
  await expect(html(page)).toHaveAttribute('data-world', 'volcano');
  await home(page);
  await expect(page.locator('#world')).toBeVisible();
});

test('"New look" shows once and opens Settings', async ({ page }) => {
  await open(page, 'forest', { daily_log_look_seen_v1: '' });
  await page.clock.runFor(6000);
  const t = page.locator('.ds-toast', { hasText: 'New look. You can go back in Settings > Design' });
  await expect(t).toBeVisible();
  await t.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('#set-design-row')).toBeVisible();
  await page.reload();
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await page.clock.runFor(8000);
  await expect(page.locator('.ds-toast')).toHaveCount(0);
});
