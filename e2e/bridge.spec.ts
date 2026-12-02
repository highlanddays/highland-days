import type { Page } from '@playwright/test';
import { hold, manual, until } from './clock';
import { expect, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

test('menyeberang jembatan kayu Lembang lewat jalan utama, berdiri di lantai jembatan', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('lembang');
    window.__BB__?.placePlayer(22.5, 19, 'e');
  });
  await page.keyboard.down('KeyD');
  expect(await until(page, async () => ((await player(page))?.x ?? 0) > 25.8, 4)).toBe(true);
  expect(await page.evaluate(() => window.__BB__?.ground(26, 19) ?? null)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__BB__?.ground(26, 21.5) ?? null)).toBeLessThan(0);
  expect(await until(page, async () => ((await player(page))?.x ?? 0) > 28.5, 4)).toBe(true);
  await page.keyboard.up('KeyD');
  expect((await page.evaluate(() => window.__BB__?.water()))?.inWater).toBe(false);
});

test('pagar jembatan menahan pemain supaya tidak tercebur dari samping', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('lembang');
    window.__BB__?.placePlayer(25.9, 19, 'n');
  });
  await hold(page, ['KeyW'], 1.5);
  expect((await player(page))?.y).toBeGreaterThan(18.1);
});

test('jembatan kayu sandbox dipasang otomatis di jalan yang memotong sungai & melengkung: pijakan naik di tengah lalu turun', async ({
  game: { page },
}) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(22.5, 16, 'e');
  });
  const ground = (x: number) => page.evaluate(([gx]) => window.__BB__?.ground(gx, 16) ?? null, [x] as const);
  const start = (await ground(24.3)) ?? 0;
  const top = (await ground(26.4)) ?? 0;
  const end = (await ground(28.5)) ?? 0;
  expect(top - start).toBeGreaterThan(0.35);
  expect(top - end).toBeGreaterThan(0.35);
  expect(top).toBeGreaterThan(0.3);
  await page.keyboard.down('KeyD');
  let peak = -Infinity;
  const crossed = await until(
    page,
    async () => {
      const p = await player(page);
      peak = Math.max(peak, (await ground(p?.x ?? 0)) ?? 0);
      return (p?.x ?? 0) > 29.5;
    },
    5,
  );
  await page.keyboard.up('KeyD');
  expect(crossed).toBe(true);
  expect(peak).toBeCloseTo(top, 1);
  expect((await player(page))?.y).toBeCloseTo(16, 0);
  expect((await page.evaluate(() => window.__BB__?.water()))?.inWater).toBe(false);
});

for (const [name, area, x, y, yaw, zoom] of [
  ['jembatan-kayu', 'lembang', 26, 19, 0.6, 1.3],
  ['jembatan-beton', 'sandbox', 34.4, 27, -0.4, 1.3],
  ['jembatan-kayu-melengkung', 'sandbox', 22.5, 18.5, -0.3, 1.1],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    test.setTimeout(120_000);
    await page.evaluate(
      async ([a, px, py, cy, cz]) => {
        await window.__BB__?.enterArea(a);
        window.__BB__?.placePlayer(px, py, 'n');
        window.__BB__?.setCamera({ yaw: cy, zoom: cz });
        window.__BB__?.freeze(true);
      },
      [area, x, y, yaw, zoom] as const,
    );
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
