import { expect, test, type Page } from '@playwright/test';
import { hasOld, shoot } from './parity';
import { MEMBER, seed } from './seed-friends';

// Old and new, same seed, same clock, same selectors: the leaderboard sheet and the group invite sheet.
// Note: the network is blocked here. The old app then has no Supabase client (its library comes from a CDN), so it
// shows the signed-out texts ("Sign in first", "Sign in to see this invite"); the new app bundles the client and
// shows the offline texts of a signed-in user. The pictures are kept for a look side by side.
const ready = async (p: Page) => expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
const openLb = async (p: Page) => {
  await ready(p);
  await p.locator('#open-lb-btn').dispatchEvent('click');
  await expect(p.locator('#lb-modal')).toHaveClass(/\bopen\b/);
  await p.waitForTimeout(900);
};

const states: [string, Record<string, string>, (p: Page) => Promise<void>][] = [
  ['friends-join', {}, openLb],
  ['friends-board', MEMBER, openLb],
  [
    'friends-groups',
    MEMBER,
    async (p) => {
      await openLb(p);
      await p.locator('#lb-seg [data-tab="groups"]').click();
      await p.waitForTimeout(400);
    },
  ],
  [
    'friends-how-points',
    {},
    async (p) => {
      await openLb(p);
      const how = p.locator('#lb-body .lb-how summary');
      if (await how.count()) await how.click();
    },
  ],
  [
    'invite-join-link',
    {},
    async (p) => {
      await ready(p);
      await p.goto(p.url().split('?')[0] + '?join=abc123');
      // the old app waits up to 20 s for sign-in before it shows a pending invite
      await expect(p.locator('#inv-modal')).toHaveClass(/\bopen\b/, { timeout: 30000 });
    },
  ],
];

// The old app shows a pending invite only once it is signed in through its Supabase client, which it cannot load
// here (CDN blocked), so the invite sheet never opens there. Not faked: the old side of this state is skipped.
const OLD_NEEDS_SUPABASE = new Set(['invite-join-link']);

for (const [name, extra, act] of states)
  for (const which of ['old', 'new'] as const)
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      test.skip(
        which === 'old' && OLD_NEEDS_SUPABASE.has(name),
        'old app gets supabase-js from a CDN that the parity run blocks, so it never signs in to show the invite',
      );
      test.setTimeout(60000);
      await shoot(page, which, name, { ...seed(), extra }, act);
    });
