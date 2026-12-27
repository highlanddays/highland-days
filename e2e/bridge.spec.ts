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
    10,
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
        await window.__BB__?.freeze(true);
      },
      [p.area, p.spawn, p.x, p.y, yaw, zoom] as const,
    );
    await expect(page).toHaveScreenshot(`${name}.png`);
  });

async function slantedBridge(page: Page) {
  await page.evaluate(() => window.__BB__?.enterArea('bandung'));
  const all = await page.evaluate(() => window.__BB__?.bridges() ?? []);
  const b = all.find((x) => x.style !== 'pier' && Math.abs(Math.sin(2 * x.angle)) > 0.2);
  if (!b) throw new Error('jembatan miring tidak ditemukan');
  return b;
}

test('jembatan miring presisi mengikuti jalan: satu tombol arah cukup untuk menyeberang lurus di atas lantai (P1B-24)', async ({
  game: { page },
}) => {
  await manual(page);
  const b = await slantedBridge(page);
  const ux = Math.cos(b.angle);
  const uy = Math.sin(b.angle);
  const keys = [
    { key: 'KeyD', x: 1, y: 0 },
    { key: 'KeyA', x: -1, y: 0 },
    { key: 'KeyS', x: 0, y: 1 },
    { key: 'KeyW', x: 0, y: -1 },
  ];
  const best = keys.reduce((a, k) => (k.x * ux + k.y * uy > a.x * ux + a.y * uy ? k : a));
  const reach = b.length / 2 + 0.4;
  await page.evaluate(
    ([x, y]) => {
      window.__BB__?.setCamera({ yaw: 0 });
      window.__BB__?.placePlayer(x, y, 's');
    },
    [b.cx - ux * reach, b.cy - uy * reach] as const,
  );
  await page.keyboard.down(best.key);
  let wet = false;
  let drift = 0;
  const crossed = await until(
    page,
    async () => {
      const p = await player(page);
      const dx = (p?.x ?? 0) - b.cx;
      const dy = (p?.y ?? 0) - b.cy;
      const u = dx * ux + dy * uy;
      if (Math.abs(u) < b.length / 2) drift = Math.max(drift, Math.abs(dy * ux - dx * uy));
      wet ||= (await page.evaluate(() => window.__BB__?.water()))?.inWater === true;
      return u > b.length / 2;
    },
    6,
  );
  await page.keyboard.up(best.key);
  expect(crossed).toBe(true);
  expect(wet).toBe(false);
  expect(drift).toBeLessThan(0.5);
});

test('snapshot jembatan-miring mengikuti garis jalan', async ({ game: { page } }) => {
  test.setTimeout(120_000);
  const b = await slantedBridge(page);
  await page.evaluate(
    async ([x, y]) => {
      window.__BB__?.placePlayer(x, y, 's');
      window.__BB__?.setCamera({ yaw: 0, zoom: 1.6 });
      await window.__BB__?.freeze(true);
    },
    [b.cx + Math.cos(b.angle) * (b.length / 2 + 1.2), b.cy + Math.sin(b.angle) * (b.length / 2 + 1.2)] as const,
  );
  await expect(page).toHaveScreenshot('jembatan-miring.png');
});

test('jembatan kayu berbalok tumpul & berkayu PBR lapuk, bayangannya dari versi balok polos yang ringan (P1B-35c4)', async ({
  game: { page },
}) => {
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  const wood = await page.evaluate(() => window.__BB__?.bridgeParts('wood'));
  expect(wood?.meshes).toBe(2);
  expect(wood?.shadowless).toBe(2);
  expect(wood?.materials).toEqual(['bridge:timber']);
  const perMeter = (wood?.triangles ?? 0) / (wood?.length ?? 1);
  expect(perMeter).toBeGreaterThan(150);
  expect(perMeter).toBeLessThan(600);
  expect(wood?.shadow?.meshes).toBe(1);
  expect(wood?.shadow?.shadowless).toBe(0);
  expect((wood?.shadow?.triangles ?? 0) / (wood?.length ?? 1)).toBeLessThan(200);
  expect((await page.evaluate(() => window.__BB__?.surfaces()))?.pbr).toBeGreaterThan(0);
});
