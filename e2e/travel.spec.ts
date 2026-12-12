import type { Page } from '@playwright/test';
import { expect, lembang, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);
const watchCards = (page: Page) =>
  page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { __cards: seen });
    new MutationObserver(() => {
      const el = document.querySelector('.fade-overlay.on .travel-place');
      const dots = document.querySelectorAll('.fade-overlay.on .travel-dots i').length;
      const text = el ? `${el.textContent}:${String(dots)}` : null;
      if (text && seen.at(-1) !== text) seen.push(text);
    }).observe(document.body, { childList: true, subtree: true, attributes: true });
  });
const cards = (page: Page) => page.evaluate(() => (window as unknown as { __cards: string[] }).__cards);
const trips = async (page: Page) => (await page.evaluate(() => window.__BB__?.travel()))?.trips ?? 0;

test('pintu rumah pemain: masuk dengan E (fade), keluar lagi ke depan rumah', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'depan_rumah_pemain'));
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.prompt()))?.text).toBe('prompt.enter');
  await expect
    .poll(async () => (await page.evaluate(() => window.__BB__?.travel()))?.preloaded, { timeout: 10_000 })
    .toContain('rumah_pemain');
  await watchCards(page);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await player(page))?.area, { timeout: 10_000 }).toBe('rumah_pemain');
  await expect(page.locator('.fade-overlay.on')).toHaveCount(0);
  await expect(page.locator('.travel-card')).toHaveCount(0);
  expect(await trips(page)).toBe(1);

  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.prompt()))?.text).toBe('prompt.exit');
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await player(page))?.area, { timeout: 10_000 }).toBe('bandung');
  await expect.poll(() => trips(page)).toBe(2);
  expect(await cards(page)).toEqual(['Rumahku:3', 'Buahbatu:3']);
});

test('layar transisi: nama tempat + animasi loading', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'depan_rumah_pemain'));
  await page.evaluate(async () => {
    await window.__BB__?.freeze(true);
    window.__BB__?.travelCard('rumah_pemain');
  });
  await expect(page.locator('.fade-overlay.on .travel-place')).toHaveText('Rumahku');
  await expect(page).toHaveScreenshot('transisi-rumah-pemain.png', { animations: 'disabled' });
  await page.evaluate(() => window.__BB__?.travelCard(null));
  await expect(page.locator('.travel-card')).toHaveCount(0);
});

test('di dalam rumah: penanda pintu keluar & dinding depan rendah', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('rumah_pemain', 'pintu'));
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.prompt()))?.text).toBe('prompt.exit');
  await page.evaluate(async () => {
    window.__BB__?.placePlayer(7.5, 5, 'n');
    await window.__BB__?.freeze(true);
  });
  await expect(page).toHaveScreenshot('interior-pintu-keluar.png');
});

test('pintu kos keluar ke rumah kos di Dago (pulau) dan bisa masuk lagi', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('kos_a', 'pintu'));
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.prompt()))?.text).toBe('prompt.exit');
  await watchCards(page);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await player(page))?.area, { timeout: 30_000 }).toBe('bandung');
  await expect(page.locator('.fade-overlay.on')).toHaveCount(0, { timeout: 15_000 });
  expect(await cards(page)).toEqual(['Dago:3']);
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.prompt()))?.text).toBe('prompt.enter');
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await player(page))?.area, { timeout: 30_000 }).toBe('kos_a');
});

test('pintu ke tempat yang belum dibuat memberi pesan ramah', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'depan_toko_bibit'));
  await page.evaluate((p) => window.__BB__?.placePlayer(p[0], p[1], 'n'), lembang(9.5, 16.2));
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.prompt()))?.text).toBe('prompt.enter');
  await page.keyboard.press('KeyE');
  await expect(page.locator('.toast')).toHaveText('Tempat ini belum dibuka. Sabar ya, lagi dibangun!', { timeout: 10_000 });
  await expect(page.locator('.travel-card')).toHaveCount(0);
  expect((await player(page))?.area).toBe('bandung');
});
