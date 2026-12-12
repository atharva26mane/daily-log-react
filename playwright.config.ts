import { defineConfig, devices } from '@playwright/test';

// Phone size used for every screenshot comparison (390 x 844, like the old app's tests).
// The old app (read-only copy at a fixed commit, fetched by scripts/fetch-old-app.sh) is served on 4174
// so parity tests can take the same screenshot of old and new.
const OLD = !!process.env.OLD_APP_DIR;
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: true,
  workers: process.env.CI ? 4 : undefined,
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    actionTimeout: 10000,
    // The service worker (public/sw.js) would answer fetches itself and skip page.route() mocks, so it is
    // off for every spec; tests/e2e/pwa.spec.ts turns it back on.
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } } }],
  webServer: [
    { command: 'npm run preview', port: 4173, reuseExistingServer: !process.env.CI },
    ...(OLD
      ? [
          {
            command: `python3 -m http.server 4174 --bind 127.0.0.1 -d ${process.env.OLD_APP_DIR}`,
            port: 4174,
            reuseExistingServer: !process.env.CI,
          },
        ]
      : []),
  ],
});
