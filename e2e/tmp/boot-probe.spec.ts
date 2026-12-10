import { test } from '@playwright/test';

test('boot', async ({ page }) => {
  page.on('console', (m) => console.log('CONSOLE', m.type(), m.text().slice(0, 300)));
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 500)));
  await page.goto('/?cinematic=0');
  await page.waitForTimeout(8000);
  console.log('BB', await page.evaluate(() => typeof window.__BB__));
});
