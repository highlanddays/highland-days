import { defineConfig, devices } from '@playwright/test';
import { chromiumArgs } from './e2e/chromium-args.ts';
import { snapshotOs } from './scripts/lib/ci.ts';
import { deviceName } from './scripts/lib/device.ts';

const PORT = 4321;
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  snapshotPathTemplate: `{testDir}/__screenshots__/{testFileName}/{arg}-{projectName}-${snapshotOs(process.platform, deviceName())}{ext}`,
  fullyParallel: true,
  workers: CI ? 1 : 3,
  timeout: CI ? 120_000 : 60_000,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI
    ? [['github'], ['html', { open: 'never' }], ['json', { outputFile: 'e2e-timing/report.json' }]]
    : [['list'], ['html', { open: 'never' }]],
  expect: {
    timeout: CI ? 45_000 : 20_000,
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.002 },
  },
  use: {
    launchOptions: { args: chromiumArgs },
    baseURL: `http://localhost:${PORT}`,
    reducedMotion: 'reduce',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: /orientation/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
    },
    { name: 'android-landscape', testIgnore: /orientation/, use: { ...devices['Galaxy S24 landscape'] } },
    { name: 'iphone-landscape', testIgnore: /orientation/, use: { ...devices['iPhone 15 landscape'], browserName: 'chromium' } },
    { name: 'android-portrait', testMatch: /orientation/, use: { ...devices['Galaxy S24'] } },
  ],
  webServer: {
    command: `npm run build:test && npx vite preview --outDir dist-test --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
