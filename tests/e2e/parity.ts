import type { Page } from '@playwright/test';
import { openSignedIn } from './helpers';

export const OLD_URL = 'http://localhost:4174/index.html';
export const NEW_URL = 'http://localhost:4173/';
export const hasOld = !!process.env.OLD_APP_DIR;

/** A fixed clock so old and new show the same day and time (Dec 12 2026, 10:18 local). */
export const FIXED_NOW = new Date('2026-12-12T10:18:00');

/**
 * Opens old or new as the same signed-in user with the same saved data, at a fixed time,
 * then lets `act` reach the screen, and saves test-results/parity/<name>-<old|new>.png.
 * No pixel assertion: the pictures are compared by eye and kept as CI artifacts (docs/parity in Phase 6).
 */
export async function shoot(
  page: Page,
  which: 'old' | 'new',
  name: string,
  seed: { data?: unknown; settings?: unknown; extra?: Record<string, string> },
  act: (page: Page) => Promise<void> = async () => {},
) {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
  await openSignedIn(page, seed, which === 'old' ? OLD_URL : NEW_URL);
  await page.waitForTimeout(800);
  await act(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `test-results/parity/${name}-${which}.png` });
}
