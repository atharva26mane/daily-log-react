import { expect, test, type Page } from '@playwright/test';
import { toSettings } from './helpers';
import { FIXED_NOW, hasOld, shoot } from './parity';
import { LOCK_KEY, lockValue } from './seed-lock';
import { seed } from './seed-settings';

// Old and new, same seed, same clock, same selectors: Settings > Lock, the PIN pad while setting a PIN, the lock at
// start, a wrong PIN, a running wait, Forgot PIN, and (Android only, so never on the website) no update banner.
const openSettings = async (p: Page) => {
  await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await toSettings(p);
  await expect(p.locator('#settings-modal')).toHaveClass(/\bopen\b/);
};
const lockSheet = async (p: Page) => {
  await openSettings(p);
  await p.locator('#set-lock-row').click();
  await expect(p.locator('#lock-modal')).toHaveClass(/\bopen\b/);
};
const pad = async (p: Page, pin: string) => {
  for (const k of pin) await p.locator(`#lk-pad [data-k="${k}"]`).click();
};
const locked = async (p: Page) => {
  await expect(p.locator('#lock-screen')).toBeVisible({ timeout: 15000 });
  await expect(p.locator('#lk-title')).toHaveText('Enter your PIN');
};
const withLock = (extra: Record<string, unknown> = {}) => ({
  ...seed(),
  extra: { [LOCK_KEY]: lockValue(undefined, extra) },
});

const states: [
  string,
  () => ReturnType<typeof seed> & { extra?: Record<string, string> },
  (p: Page) => Promise<void>,
][] = [
  ['lock-sheet-off', () => seed(), lockSheet],
  [
    'lock-set-first',
    () => seed(),
    async (p) => {
      await lockSheet(p);
      await p.locator('#lk-sw').locator('xpath=ancestor::label[1]').click();
      await expect(p.locator('#lk-title')).toHaveText('Choose a 4-digit PIN');
      await pad(p, '12');
    },
  ],
  [
    'lock-set-mismatch',
    () => seed(),
    async (p) => {
      await lockSheet(p);
      await p.locator('#lk-sw').locator('xpath=ancestor::label[1]').click();
      await pad(p, '1234');
      await expect(p.locator('#lk-title')).toHaveText('Type it again');
      await pad(p, '4321');
      await expect(p.locator('#lk-msg')).toHaveText('The two PINs did not match. Start again.');
    },
  ],
  [
    'lock-sheet-on',
    () => withLock(),
    async (p) => {
      await locked(p);
      await pad(p, '2580');
      await expect(p.locator('#lock-screen')).toBeHidden({ timeout: 10000 });
      await lockSheet(p);
      await expect(p.locator('#lk-sw')).toBeChecked();
    },
  ],
  ['lock-start', () => withLock(), locked],
  [
    'lock-wrong',
    () => withLock(),
    async (p) => {
      await locked(p);
      await pad(p, '1111');
      await expect(p.locator('#lk-msg')).toHaveText('Wrong PIN. 4 tries left before a wait.', { timeout: 10000 });
    },
  ],
  [
    'lock-wait',
    () => withLock({ level: 1, lockUntil: FIXED_NOW.getTime() + 90000 }),
    async (p) => {
      await locked(p);
      await expect(p.locator('#lk-msg')).toHaveText('Too many tries. Try again in 1:30');
    },
  ],
  [
    'lock-forgot',
    () => withLock(),
    async (p) => {
      await locked(p);
      await p.locator('#lk-forgot').click();
      await expect(p.locator('#lk-confirm')).toBeVisible();
    },
  ],
];

for (const [name, data, act] of states) {
  for (const which of ['old', 'new'] as const) {
    test(`parity: ${name} (${which})`, async ({ page }) => {
      test.skip(which === 'old' && !hasOld, 'old app not fetched');
      await shoot(page, which, name, data(), act);
    });
  }
}

for (const which of ['old', 'new'] as const) {
  test(`parity: no update banner on the website (${which})`, async ({ page }) => {
    test.skip(which === 'old' && !hasOld, 'old app not fetched');
    await shoot(page, which, 'apk-none', seed(), async (p) => {
      await expect(p.locator('#tabbar')).toBeVisible({ timeout: 15000 });
      await p.waitForTimeout(4500);
      await expect(p.locator('#apk-up')).toHaveCount(0);
    });
  });
}
