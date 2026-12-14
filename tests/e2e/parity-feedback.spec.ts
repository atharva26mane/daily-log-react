import { expect, test, type Page, type Route } from '@playwright/test';
import { toSettings } from './helpers';
import { FIXED_NOW, hasOld, shoot } from './parity';
import { seed } from './seed-settings';

// Old and new, same seed, same clock, same selectors: the Send feedback sheet, and the admin panel (people + all
// feedback) with the Supabase answers mocked.
const NOW = FIXED_NOW.getTime();
const iso = (ago: number) => new Date(NOW - ago).toISOString();
const UID = '00000000-0000-4000-8000-000000000001';
const PEOPLE = [
  {
    id: 'p1',
    email: 'new.person@example.com',
    name: 'New Person',
    status: 'pending',
    ai_access: false,
    created_at: iso(600000),
    last_seen: iso(600000),
  },
  {
    id: UID,
    email: 'test@example.com',
    name: 'Test',
    status: 'approved',
    ai_access: true,
    created_at: iso(9e9),
    last_seen: iso(30000),
  },
  {
    id: 'a1',
    email: 'asha@example.com',
    name: 'Asha',
    status: 'approved',
    ai_access: false,
    created_at: iso(5e8),
    last_seen: iso(7200000),
  },
  {
    id: 'b1',
    email: 'spam@example.com',
    name: 'Spam',
    status: 'blocked',
    ai_access: false,
    created_at: iso(9e8),
    last_seen: iso(9e8),
  },
];
const FEEDBACK = [
  {
    id: 'f1',
    name: 'Asha',
    email: 'asha@example.com',
    message: 'The water tank is lovely.',
    created_at: iso(86400000),
  },
  {
    id: 'f2',
    name: '',
    email: 'new.person@example.com',
    message: 'Please add a dark theme.',
    created_at: iso(3600000),
  },
];

async function mockRest(p: Page) {
  const reply = (body: unknown) => async (r: Route) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'content-range': '0-0/1' },
      body: JSON.stringify(body),
    });
  await p.route(/\/rest\/v1\/profiles/, reply(PEOPLE));
  await p.route(/\/rest\/v1\/feedback/, reply(FEEDBACK));
}
const openSettings = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await toSettings(p);
  await expect(p.locator('#settings-modal')).toHaveClass(/\bopen\b/);
};
const feedback = async (p: Page) => {
  await openSettings(p);
  await p.locator('#set-fb-row').click();
  await expect(p.locator('#fb-modal')).toHaveClass(/\bopen\b/);
};
const admin = () => ({
  ...seed(),
  extra: {
    daily_log_auth_v1: JSON.stringify({
      uid: UID,
      email: 'atharva26mane@gmail.com',
      name: 'Test',
      status: 'approved',
      ai: true,
      admin: true,
    }),
  },
});

const states: [
  string,
  () => ReturnType<typeof seed> & { extra?: Record<string, string> },
  (p: Page) => Promise<void>,
][] = [
  ['feedback-sheet', () => seed(), feedback],
  [
    'feedback-typed',
    () => seed(),
    async (p) => {
      await feedback(p);
      await p.locator('#fb-text').fill('The reminder came twice this morning.');
    },
  ],
  [
    'feedback-too-short',
    () => seed(),
    async (p) => {
      await feedback(p);
      await p.locator('#fb-text').fill('hi');
      await p.locator('#fb-send').click();
      await expect(p.locator('#toast')).toHaveText('Write a message first');
    },
  ],
  [
    'admin-panel',
    admin,
    async (p) => {
      await mockRest(p);
      await openSettings(p);
      await p.locator('#set-admin-row').click();
      await expect(p.locator('#admin-modal')).toHaveClass(/\bopen\b/);
      await expect(p.locator('#adm-list .adm-card')).toHaveCount(4, { timeout: 10000 });
      await expect(p.locator('#adm-fb .adm-fb')).toHaveCount(2);
    },
  ],
  [
    'admin-feedback',
    admin,
    async (p) => {
      await mockRest(p);
      await openSettings(p);
      await p.locator('#set-admin-row').click();
      await expect(p.locator('#adm-fb .adm-fb')).toHaveCount(2, { timeout: 10000 });
      // the new admin panel shows Feedback as its own section; the old one has no switch
      const seg = p.locator('#admin-modal [role="radio"]', { hasText: 'Feedback' });
      if (await seg.count()) await seg.click();
      await p.locator('#adm-fb').scrollIntoViewIfNeeded();
    },
  ],
];

// The old app loads supabase-js from cdn.jsdelivr.net, which parity.ts blocks, so it has no Supabase client and the
// admin panel never asks for people or feedback (the mocked answers are never read). These states exist only on the
// new app here; the old one is not faked.
const OLD_NEEDS_SUPABASE = new Set(['admin-panel', 'admin-feedback']);

for (const [name, data, act] of states) {
  for (const which of ['old', 'new'] as const) {
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      test.skip(
        which === 'old' && OLD_NEEDS_SUPABASE.has(name),
        'old app gets supabase-js from a CDN that the parity run blocks, so it cannot load the admin lists',
      );
      await shoot(page, which, name, data(), act);
    });
  }
}
