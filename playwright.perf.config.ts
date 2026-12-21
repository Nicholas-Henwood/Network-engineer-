import { defineConfig } from '@playwright/test';

/**
 * Performance runs (`npm run perf`): Chrome in a visible window so the real GPU is used.
 * Desktop: Medium at 1920×1080. Phone: Low at 844×390, DPR 3, with 4× CPU throttling.
 * Results are written to docs/PERF.md by hand from the printed summary.
 */
export default defineConfig({
  testDir: 'tests/perf',
  outputDir: 'test-results/perf',
  fullyParallel: false,
  workers: 1,
  timeout: 240_000,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4174',
    headless: false,
    serviceWorkers: 'allow',
  },
  webServer: {
    command: 'npm run preview:e2e',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    {
      name: 'perf-desktop',
      use: {
        browserName: 'chromium',
        viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 1,
        hasTouch: false,
        isMobile: false,
      },
      metadata: { preset: 'medium', cpu: 1 },
    },
    {
      name: 'perf-phone',
      use: {
        browserName: 'chromium',
        viewport: { width: 844, height: 390 },
        deviceScaleFactor: 3,
        hasTouch: true,
        isMobile: true,
      },
      metadata: { preset: 'low', cpu: 4 },
    },
  ],
});
