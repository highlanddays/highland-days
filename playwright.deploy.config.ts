import { defineConfig, devices } from '@playwright/test';
import { chromiumArgs } from './e2e/chromium-args.ts';

const url = process.env.DEPLOY_URL;
if (!url) throw new Error('DEPLOY_URL wajib diisi');

export default defineConfig({
  testDir: 'e2e-deploy',
  outputDir: 'test-results',
  retries: 2,
  timeout: 150_000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    launchOptions: { args: chromiumArgs },
    baseURL: url,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
    { name: 'android-landscape', use: { ...devices['Galaxy S24 landscape'] } },
  ],
});
