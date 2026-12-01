import type { Page } from '@playwright/test';
import { PLAYER } from '../src/config/balance';
import { expect, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);
const water = (page: Page) => page.evaluate(() => window.__BB__?.water() ?? null);
const surface = (page: Page, x: number, z: number) =>
  page.evaluate(([px, pz]) => window.__BB__?.waterSurface(px, pz) ?? null, [x, z] as const);

test('hulu sungai yang dangkal bisa diarungi sampai seberang', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(35, 11.9, 's');
  });
  await page.keyboard.down('KeyS');
  await expect.poll(async () => (await water(page))?.inWater, { timeout: 15_000 }).toBe(true);
  await expect.poll(async () => (await player(page))?.y ?? 0, { timeout: 20_000 }).toBeGreaterThan(15.2);
  await page.keyboard.up('KeyS');
  expect((await water(page))?.inWater).toBe(false);
});

test('alur sungai yang dalam dekat jembatan menghalangi pemain', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(24, 18.5, 'e');
  });
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await water(page))?.inWater, { timeout: 15_000 }).toBe(true);
  await page.waitForTimeout(2500);
  const p = await player(page);
  await page.keyboard.up('KeyD');
  expect(p?.x).toBeGreaterThan(25);
  expect(p?.x).toBeLessThanOrEqual(26 - PLAYER.radius + 1e-6);
});

test('arus sungai sandbox mengikuti kelokan: ke barat di hulu, menyerong di tikungan, ke selatan di bawah jembatan', async ({
  game: { page },
}) => {
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  const upstream = await surface(page, 37, 13);
  expect(upstream?.flow.x).toBeLessThan(-0.5);
  expect(Math.abs(upstream?.flow.z ?? 1)).toBeLessThan(0.3);
  const bend = await surface(page, 28, 14);
  expect(bend?.flow.x).toBeLessThan(-0.15);
  expect(bend?.flow.z).toBeGreaterThan(0.15);
  const south = await surface(page, 27, 17);
  expect(south?.flow.z).toBeGreaterThan(0.5);
  const outlet = await surface(page, 31, 28);
  expect(outlet?.flow.z).toBeGreaterThan(0.4);
});

test('snapshot sungai-berkelok', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(30.5, 17.6, 'w');
    window.__BB__?.setCamera({ zoom: 0.8, yaw: 0.25 });
    window.__BB__?.freeze(true);
  });
  await expect(page).toHaveScreenshot('sungai-berkelok.png');
});
