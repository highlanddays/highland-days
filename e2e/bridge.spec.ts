import type { Page } from '@playwright/test';
import { hold, manual, until } from './clock';
import { LEMBANG_LIFT, expect, lembang, spot, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

test('menyeberang jembatan kayu Lembang lewat jalan utama, berdiri di lantai jembatan', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung', 'lembang');
      window.__BB__?.placePlayer(x, y, 'e');
    },
    lembang(22.5, 19),
  );
  const ground = (x: number, y: number) => page.evaluate(([gx, gy]) => window.__BB__?.ground(gx, gy) ?? null, lembang(x, y));
  await page.keyboard.down('KeyD');
  expect(await until(page, async () => ((await player(page))?.x ?? 0) > lembang(25.8, 0)[0], 4)).toBe(true);
  expect(await ground(26, 19)).toBeGreaterThan(LEMBANG_LIFT);
  expect(await ground(26, 21.5)).toBeLessThan(LEMBANG_LIFT);
  expect(await until(page, async () => ((await player(page))?.x ?? 0) > lembang(28.5, 0)[0], 4)).toBe(true);
  await page.keyboard.up('KeyD');
  expect((await page.evaluate(() => window.__BB__?.water()))?.inWater).toBe(false);
});

test('pagar jembatan menahan pemain supaya tidak tercebur dari samping', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung', 'lembang');
      window.__BB__?.placePlayer(x, y, 'n');
    },
    lembang(25.9, 19),
  );
  await hold(page, ['KeyW'], 1.5);
  expect((await player(page))?.y).toBeGreaterThan(lembang(0, 18.1)[1]);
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
    const p = spot(area, x, y);
    await page.evaluate(
      async ([a, s, px, py, cy, cz]) => {
        await window.__BB__?.enterArea(a, s);
        window.__BB__?.placePlayer(px, py, 'n');
        window.__BB__?.setCamera({ yaw: cy, zoom: cz });
        window.__BB__?.freeze(true);
      },
      [p.area, p.spawn, p.x, p.y, yaw, zoom] as const,
    );
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
