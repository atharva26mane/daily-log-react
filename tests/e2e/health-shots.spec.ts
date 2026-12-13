import { expect, test, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { seed } from './seed-settings';

// Phone-size pictures (390 x 844) of ask E Part A for the owner to look at: Settings > Alerts > Health check, the
// Home warning card ("Some reminders may not ring"), the Home card for two apps ("Alerts are on in more than one app")
// and a chat card whose time today has passed. The phone's answer is stood in by dl_health_test (read only under
// browser automation). In CI they go to test-results/parity, saved to the parity-shots-<branch> branch.
// Locally: HC_SHOTS_DIR=/some/dir npx playwright test health-shots.
const DIR = process.env.HC_SHOTS_DIR || (process.env.CI ? 'test-results/parity' : '');
const BASE = process.env.HC_BASE || 'http://localhost:4173/';
const NOW = new Date('2026-12-13T22:00:00');

const COMBOS: [string, string, string][] = [
  ['forest-light', 'forest', 'light'],
  ['volcano-dark', 'volcano', 'dark'],
  ['himalaya-light', 'himalaya', 'light'],
];

const CH = (on: boolean) => [
  { id: 'water', name: 'Water', on: true },
  { id: 'reminders', name: 'Reminders', on },
  { id: 'todos', name: 'To-dos', on: true },
];
const BASE_ST = {
  notes: true,
  exact: true,
  battery: true,
  mic: true,
  fullScreen: true,
  restricted: false,
  bucket: 10,
  maker: 'samsung',
  sdk: 36,
  channels: CH(true),
  others: [] as string[],
  planned: 6,
  snoozed: 0,
  nextAt: new Date('2026-12-14T07:00:00').getTime(),
};
const BAD = { ...BASE_ST, battery: false, restricted: true, channels: CH(false) };

const openAlerts = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await p.locator('.tab[data-tab="settings"]').click();
  await p.locator('#set-alerts-row').scrollIntoViewIfNeeded();
  await p.locator('#set-alerts-row').click();
  await expect(p.locator('#al-modal')).toHaveClass(/\bopen\b/);
};
const home = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
};
const J = (o: object) => ({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [], ...o });

type Shot = { st?: object; from?: string; ai?: object; act: (p: Page) => Promise<void> };
const SCREENS: [string, Shot][] = [
  [
    'health-check',
    {
      st: { ...BAD, others: ['com.atharva.dailylog'] },
      act: async (p) => {
        await openAlerts(p);
        await expect(p.locator('#hc-battery')).toBeVisible();
      },
    },
  ],
  [
    'health-check-fine',
    {
      st: BASE_ST,
      from: 'here',
      act: async (p) => {
        await openAlerts(p);
        await expect(p.locator('#hc-note')).toContainText('Everything is set');
      },
    },
  ],
  [
    'home-warning',
    {
      st: BAD,
      from: 'here',
      act: async (p) => {
        await home(p);
        await p.locator('#hc-warn-home').evaluate((e) => e.scrollIntoView({ block: 'center' }));
      },
    },
  ],
  [
    'home-two-apps',
    {
      st: { ...BASE_ST, others: ['com.atharva.dailylog'] },
      act: async (p) => {
        await home(p);
        await p.locator('#hc-dup-home').evaluate((e) => e.scrollIntoView({ block: 'center' }));
      },
    },
  ],
  [
    'chat-time-passed',
    {
      ai: J({
        reply: 'I will add the to-do Call the bank at 9 AM today. Okay?',
        todos: [{ text: 'Call the bank', time: '09:00', when: 'today' }],
      }),
      act: async (p) => {
        await home(p);
        await p.locator('#tabbar [data-tab="add"]').click();
        await expect(p.locator('#qa-modal.open')).toBeVisible();
        await p.locator('#qa-ask .go').click();
        await expect(p.locator('#chat-modal.open #chat-input')).toBeVisible();
        await p.locator('#chat-input').fill('Add to-do: call the bank at 9 am today');
        await p.locator('#chat-send-btn').click();
        await expect(p.locator('.r2-passed')).toBeVisible({ timeout: 10000 });
        await p.waitForTimeout(1800);
      },
    },
  ],
];

for (const [cname, theme, mode] of COMBOS) {
  for (const [name, o] of SCREENS) {
    test(`shot ${name} ${cname}`, async ({ page }) => {
      test.skip(!DIR, 'HC_SHOTS_DIR not set (and not CI)');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.clock.setFixedTime(NOW);
      await page.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
      const s = seed();
      const extra: Record<string, string> = {
        daily_log_theme_v1: theme,
        daily_log_ds_v1: JSON.stringify({ mode }),
        daily_log_push_v1: '1',
      };
      if (o.st) extra.dl_health_test = JSON.stringify(o.st);
      if (o.from) extra.dl_alerts_from = o.from;
      if (o.ai)
        extra.daily_log_auth_v1 = JSON.stringify({
          uid: '00000000-0000-4000-8000-000000000001',
          email: 'test@example.com',
          name: 'Test',
          status: 'approved',
          ai: true,
          admin: false,
        });
      await openSignedIn(page, { data: s.data, settings: s.settings, extra }, BASE);
      if (o.ai) {
        const body = JSON.stringify({ text: JSON.stringify(o.ai), provider: 'mock', model: 'mock' });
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
      await o.act(page);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${DIR}/hc-${name}-${cname}.png` });
    });
  }
}
