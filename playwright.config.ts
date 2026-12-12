import { defineConfig, devices } from '@playwright/test';

// Phone size used for every screenshot comparison (390 x 844, like the old app's tests).
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:4173', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } } }],
  webServer: { command: 'npm run preview', port: 4173, reuseExistingServer: !process.env.CI },
});
