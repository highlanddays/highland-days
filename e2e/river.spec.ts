import type { Page } from '@playwright/test';
import { manual, step, until } from './clock';
import { expect, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);
const water = (page: Page) => page.evaluate(() => window.__BB__?.water() ?? null);
const surface = (page: Page, x: number, z: number) =>
  page.evaluate(([px, pz]) => window.__BB__?.waterSurface(px, pz) ?? null, [x, z] as const);

test('hulu sungai yang dangkal bisa diarungi sampai seberang', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(35, 11.9, 's');
  });
  await page.keyboard.down('KeyS');
  expect(await until(page, async () => (await water(page))?.inWater === true, 3)).toBe(true);
  expect(await until(page, async () => ((await player(page))?.y ?? 0) > 15.2, 6)).toBe(true);
  await page.keyboard.up('KeyS');
  expect((await water(page))?.inWater).toBe(false);
});

test('alur sungai yang dalam dekat jembatan bisa diseberangi dengan berenang (P1B-06c)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(24, 18.5, 'e');
  });
  await page.keyboard.down('KeyD');
  expect(await until(page, async () => (await water(page))?.inWater === true, 3)).toBe(true);
  expect(await until(page, async () => (await water(page))?.swimming === true, 4)).toBe(true);
  await step(page, 1.5);
  const p = await player(page);
  await page.keyboard.up('KeyD');
  expect(p?.x).toBeGreaterThan(26.5);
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
    await window.__BB__?.freeze(true);
  });
  await expect(page).toHaveScreenshot('sungai-berkelok.png');
});

test('permukaan air mengikuti bentuk (titik tiap 0,5 m) & tahu kedalamannya: dangkal di tepi, dalam di tengah', async ({
  game: { page },
}) => {
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  const mid = await surface(page, 31.5, 22.5);
  expect(mid?.spacing).toBeLessThan(0.01);
  expect(mid?.depth).toBeGreaterThan(0.35);
  const shore = await surface(page, 31, 19.5);
  expect(shore?.depth).toBeGreaterThan(-0.2);
  expect(shore?.depth).toBeLessThan(0.25);
  const ford = await surface(page, 35, 13.5);
  expect(ford?.depth).toBeGreaterThan(0.05);
  expect(ford?.depth).toBeLessThan(0.35);
});

for (const [name, x, y, zoom, yaw] of [
  ['air-kolam-sungai', 32, 23.5, 2.2, 0.3],
  ['air-tepi-dekat', 32, 23.5, 0.6, 0.3],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, cz, cy]) => {
        await window.__BB__?.enterArea('sandbox');
        window.__BB__?.placePlayer(px, py, 'n');
        window.__BB__?.setCamera({ zoom: cz, yaw: cy });
        await window.__BB__?.freeze(true);
      },
      [x, y, zoom, yaw] as const,
    );
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
