import { defineConfig, devices } from '@playwright/test';

// Phone size used for every screenshot comparison (390 x 844, like the old app's tests).
// The old app (read-only copy at a fixed commit, fetched by scripts/fetch-old-app.sh) is served on 4174
// so parity tests can take the same screenshot of old and new.
const OLD = !!process.env.OLD_APP_DIR;
// E2E_PORT: several checkouts can run at once. PW_CHROME: a browser that is already on the machine.
const PORT = Number(process.env.E2E_PORT || 4173);
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: true,
  workers: process.env.CI ? 4 : undefined,
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    actionTimeout: 10000,
    // The service worker (public/sw.js) would answer fetches itself and skip page.route() mocks, so it is
    // off for every spec; tests/e2e/pwa.spec.ts turns it back on.
    serviceWorkers: 'block',
    ...(process.env.PW_CHROME ? { launchOptions: { executablePath: process.env.PW_CHROME } } : {}),
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: [/worlds\//, /live-audit-worlds/],
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
    // the living worlds follow the time of day: their specs run on Indian time wherever they run
    {
      name: 'worlds',
      testMatch: [/worlds\/.*\.spec\.ts/, /live-audit-worlds\.spec\.ts/],
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kolkata' },
    },
  ],
  webServer: [
    { command: `npx vite preview --port ${PORT}`, port: PORT, reuseExistingServer: !process.env.CI },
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
