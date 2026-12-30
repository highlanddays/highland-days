import { expect, test, type Page } from '@playwright/test';
import { watchConsole } from './fixtures';

const toTitle = (page: Page) => page.waitForFunction(() => window.__BB__?.scene() === 'Title', null, { timeout: 60_000 });

test.describe.configure({ timeout: 120_000 });

test.describe('tanpa service worker', () => {
  test.use({ serviceWorkers: 'block' });

  test('jaringan lambat: layar "Mengunduh aset game" tampil dengan persen & MB sebelum layar judul', async ({ page }) => {
    const problems: string[] = [];
    watchConsole(page, problems);
    await page.route('**/assets/**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 80));
      await route.continue();
    });
    await page.goto('/');
    const screen = page.locator('.download');
    await expect(screen).toBeVisible();
    await expect(screen.locator('.download-title')).toHaveText('Mengunduh aset game');
    await expect(screen.locator('.download-label')).toHaveText(/^\d{1,3}% · \d+,\d \/ \d+,\d MB$/);
    await expect(screen.locator('.download-note')).toHaveText('Cukup sekali. Berikutnya game langsung terbuka.');
    await expect(screen.locator('[role=progressbar]')).toHaveAttribute('aria-valuenow', /^[1-9]\d?$/);
    await page.screenshot({ path: test.info().outputPath('unduh.png') });
    expect(await page.evaluate(() => window.__BB__?.scene() ?? null)).not.toBe('Title');
    const preparing = page.locator('.preparing');
    await expect(preparing).toHaveText('Menyiapkan dunia…');
    await page.screenshot({ path: test.info().outputPath('menyiapkan.png') });
    await toTitle(page);
    await expect(preparing).toBeHidden();
    await expect(screen).toBeHidden();
    expect(problems.filter((p) => !p.includes('blocked by Playwright'))).toEqual([]);
  });

  test('unduhan gagal: pesan ramah + tombol "Coba lagi", lalu berhasil masuk layar judul', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const broken = '**/assets/maps/index.json*';
    let tries = 0;
    await page.route(broken, async (route) => {
      tries++;
      await route.abort();
    });
    await page.goto('/');
    const alert = page.locator('.download [role=alert]');
    await expect(alert).toHaveText('Unduhan terputus. Periksa koneksi internet, lalu coba lagi.');
    expect(tries).toBe(3);
    await page.screenshot({ path: test.info().outputPath('gagal.png') });
    await page.unroute(broken);
    await page.getByRole('button', { name: 'Coba lagi' }).click();
    await toTitle(page);
    await expect(page.locator('.download')).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test('kunjungan pertama: game memuat aset dengan URL yang sama persis dengan unduhan, jadi tidak diunduh ulang (P1B-14)', async ({
  page,
}) => {
  const problems: string[] = [];
  watchConsole(page, problems);
  const urls = new Map<string, Set<string>>();
  page.context().on('request', (request) => {
    const url = new URL(request.url());
    if (!/\/assets\/(textures|models|libs)\//.test(url.pathname)) return;
    const seen = urls.get(url.pathname) ?? new Set<string>();
    seen.add(url.search);
    urls.set(url.pathname, seen);
  });
  await page.goto('/');
  await toTitle(page);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await page.waitForTimeout(500);
  expect(urls.size).toBeGreaterThan(5);
  expect([...urls].filter(([, versions]) => versions.size > 1).map(([path, versions]) => [path, [...versions]])).toEqual([]);
  expect(problems).toEqual([]);
});

test('kunjungan berikutnya langsung: semua aset inti diambil dari cache, tidak diunduh ulang', async ({ page }) => {
  const problems: string[] = [];
  watchConsole(page, problems);
  await page.goto('/');
  await toTitle(page);
  const first = await page.evaluate(() => window.__BB__?.downloads());
  expect(first?.fetched).toBeGreaterThan(20);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const network: string[] = [];
  page.on('response', (response) => {
    const url = response.url();
    if (url.includes('/assets/') && !url.includes('/audio/music/') && !response.fromServiceWorker()) network.push(url);
  });
  await page.reload();
  await toTitle(page);
  await expect(page.locator('.download')).toBeHidden();
  const second = await page.evaluate(() => window.__BB__?.downloads());
  expect(second).toEqual({ fetched: 0, cached: first?.fetched });
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  expect(network).toEqual([]);
  expect(problems).toEqual([]);
});
