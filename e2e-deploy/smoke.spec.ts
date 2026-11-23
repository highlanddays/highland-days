import { expect, test } from '@playwright/test';

test('URL deploy menampilkan layar judul tanpa error', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(`${m.type()}: ${m.text()}`));
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('Highland Days');
  await expect(page.locator('#game canvas')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.version-badge')).toHaveText(/^Versi \d+\.\d+\.\d+$/, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__BB__)).toBeUndefined();
  expect(errors).toEqual([]);
});

test('aset statis & header keamanan', async ({ request }) => {
  const font = await request.get('/assets/fonts/press-start-2p-400.woff2');
  expect(font.status()).toBe(200);
  const home = await request.get('/');
  expect(home.headers()['x-content-type-options']).toBe('nosniff');
  expect(home.headers()['x-frame-options']).toBe('DENY');
});
