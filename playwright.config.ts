import { defineConfig, devices } from '@playwright/test';

/** WebGL in headless Chromium runs on SwiftShader (software rendering). */
const chromiumGl = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: false,
  workers: 2,
  retries: process.env['CI'] ? 1 : 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4174',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    serviceWorkers: 'allow',
  },
  webServer: {
    command: 'npm run preview:e2e',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: !process.env['CI'],
    timeout: 60_000,
  },
  projects: [
    {
      name: 'desktop',
      use: {
        browserName: 'chromium',
        viewport: { width: 1366, height: 768 },
        deviceScaleFactor: 1,
        hasTouch: false,
        isMobile: false,
        launchOptions: { args: chromiumGl },
      },
    },
    {
      name: 'phone-landscape',
      use: {
        browserName: 'chromium',
        viewport: { width: 844, height: 390 },
        deviceScaleFactor: 3,
        hasTouch: true,
        isMobile: true,
        userAgent: devices['Galaxy S9+']?.userAgent ?? '',
        launchOptions: { args: chromiumGl },
      },
    },
    {
      name: 'phone-portrait',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        hasTouch: true,
        isMobile: true,
        userAgent: devices['Galaxy S9+']?.userAgent ?? '',
        launchOptions: { args: chromiumGl },
      },
    },
    {
      name: 'iphone-webkit',
      use: {
        browserName: 'webkit',
        viewport: { width: 852, height: 393 },
        deviceScaleFactor: 3,
        hasTouch: true,
        isMobile: true,
        userAgent: devices['iPhone 15']?.userAgent ?? devices['iPhone 14']?.userAgent ?? '',
      },
    },
  ],
});
