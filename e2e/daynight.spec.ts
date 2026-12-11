import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const at = (page: Page, hour: number, minute = 0) =>
  page.evaluate(
    ([h, m]) => {
      const api = window.__BB__;
      api?.setWorldTime(api.worldTimeAt(2, h, m));
    },
    [hour, minute] as const,
  );
const glow = (page: Page) => page.evaluate(() => window.__BB__?.glow() ?? null);

test('siang/malam mengikuti jam bersama; jendela & lampu jalan menyala saat malam (P2-03)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await at(page, 12);
  await expect.poll(async () => (await glow(page))?.hour).toBeCloseTo(12, 1);
  expect((await glow(page))?.level).toBe(0);
  expect((await glow(page))?.materials).toBeGreaterThanOrEqual(2);
  expect((await page.evaluate(() => window.__BB__?.lighting()))?.phase).not.toBe('night');
  await at(page, 22, 30);
  await expect.poll(async () => (await glow(page))?.hour).toBeCloseTo(22.5, 1);
  expect((await glow(page))?.level).toBeGreaterThan(0.95);
  expect((await page.evaluate(() => window.__BB__?.lighting()))?.phase).toBe('night');
  await at(page, 18, 0);
  await expect.poll(async () => (await glow(page))?.hour).toBeCloseTo(18, 1);
  const dusk = (await glow(page))?.level ?? -1;
  expect(dusk).toBeGreaterThan(0);
  expect(dusk).toBeLessThan(1);
});

test('di dalam rumah jendela tidak menyala walau malam', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('rumah_pemain', 'pintu'));
  await at(page, 23);
  await expect.poll(async () => (await glow(page))?.hour).toBeCloseTo(23, 1);
  expect((await glow(page))?.level).toBe(0);
});

test('snapshot Buahbatu malam: lampu jalan & jendela menyala', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await at(page, 21);
  await expect.poll(async () => (await glow(page))?.level).toBeGreaterThan(0.95);
  await page.evaluate(async () => {
    window.__BB__?.setCamera({ yaw: 0.9, zoom: 2 });
    await window.__BB__?.freeze(true);
  });
  await expect(page).toHaveScreenshot('buahbatu-malam.png');
});

test('neonbox toko padam di siang hari, menyala saat malam (P1B-26)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await at(page, 14, 50);
  await expect.poll(async () => (await glow(page))?.neon.length ?? 0).toBeGreaterThan(0);
  expect(Math.max(...((await glow(page))?.neon ?? [1]))).toBe(0);
  await at(page, 21);
  await expect.poll(async () => Math.min(...((await glow(page))?.neon ?? [0]))).toBeGreaterThan(0.4);
});
