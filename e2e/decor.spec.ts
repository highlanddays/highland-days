import type { Page } from '@playwright/test';
import { step } from './clock';
import { expect, spot, test } from './fixtures';

const decor = (page: Page) => page.evaluate(() => window.__BB__?.decor() ?? null);

test('hiasan darat sandbox: bunga 3D beraneka warna di zona bunga, batu di kaki tebing, hiasan manual terpasang', async ({
  game: { page },
}) => {
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  const d = await decor(page);
  const auto = d?.flowers.filter((f) => !f.manual) ?? [];
  expect(auto.length).toBeGreaterThan(80);
  expect(new Set(auto.map((f) => f.color)).size).toBeGreaterThanOrEqual(4);
  expect(d?.flowerMaterial).toBe('flower');
  expect(d?.flowerMap).toMatch(/^textures\/flowers\/atlas-\d+\.ktx2$/);
  expect(d?.flowerCells).toBeGreaterThan(0);
  expect(d?.flowerShadow).toBe(false);
  expect(d?.blocks).toBeLessThanOrEqual(6);
  expect(auto.every((f) => !(f.x >= 22.7 && f.x <= 32.3 && f.z >= 4.7 && f.z <= 11.3))).toBe(true);
  expect(auto.every((f) => Math.abs(f.z - 16) > 0.7 && Math.abs(f.x - 20) > 0.7)).toBe(true);
  const ground = await page.evaluate(
    (list) => list.map(([x, z]) => window.__BB__?.ground(x, z) ?? 0),
    auto.slice(0, 20).map((f) => [f.x, f.z] as const),
  );
  auto.slice(0, 20).forEach((f, i) => {
    expect(Math.abs(f.y - (ground[i] ?? 0))).toBeLessThan(0.05);
  });

  const manual = d?.flowers.filter((f) => f.manual) ?? [];
  expect(manual).toHaveLength(8);
  expect(manual.filter((f) => f.color === 'merah_muda')).toHaveLength(3);
  expect(manual.every((f) => f.x > 8 && f.x < 11 && f.z > 12 && f.z < 14.5)).toBe(true);

  const rocks = d?.rocks ?? [];
  expect(rocks.filter((r) => r.manual)).toHaveLength(3);
  expect(rocks.filter((r) => r.foot).length).toBeGreaterThanOrEqual(5);
  expect(rocks.filter((r) => !r.foot && !r.manual).length).toBeLessThan(rocks.filter((r) => r.foot).length);
  expect(d?.rockMaterial).toBe('rock-decor');
  expect(d?.rockShadow).toBe(true);
});

test('hiasan air: alang-alang & teratai bertekstur foto: alang-alang di tepi air, teratai di air tenang, manual terpasang, ikut kualitas', async ({
  game: { page },
}) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.manualTime(true);
    await window.__BB__?.setGraphics({ tier: 'high' });
  });
  await step(page, 0.1);
  const d = await decor(page);
  const reeds = d?.reeds ?? [];
  const lilies = d?.lilies ?? [];
  expect(reeds.filter((r) => !r.manual).length).toBeGreaterThan(60);
  expect(reeds.filter((r) => r.manual)).toHaveLength(2);
  expect(lilies.filter((l) => !l.manual).length).toBeGreaterThanOrEqual(5);
  expect(lilies.filter((l) => l.manual && l.bloom)).toHaveLength(1);
  expect(d?.blooms).toBeGreaterThan(1);
  expect(d?.blooms).toBeLessThan(lilies.length);
  expect(d?.reedMaterial).toBe('flower');
  expect(d?.lilyMaterial).toBe('flower');
  const water = await page.evaluate(
    (list) =>
      list.map(([x, z]) => {
        const w = window.__BB__?.waterSurface(x, z);
        return { depth: w?.depth ?? null, flow: Math.hypot(w?.flow.x ?? 0, w?.flow.z ?? 0) };
      }),
    lilies.filter((l) => !l.manual).map((l) => [l.x, l.z] as const),
  );
  expect(water.every((w) => w.depth !== null && w.depth > 0.15 && w.flow < 0.8)).toBe(true);
  expect(water.reduce((s, w) => s + w.flow, 0) / water.length).toBeLessThan(0.45);
  const ground = await page.evaluate(
    (list) => list.map(([x, z]) => window.__BB__?.ground(x, z) ?? 0),
    reeds.slice(0, 20).map((r) => [r.x, r.z] as const),
  );
  reeds.slice(0, 20).forEach((r, i) => {
    expect(Math.abs(r.y - (ground[i] ?? 0))).toBeLessThan(0.05);
  });
  const high = d?.reedsDrawn ?? 0;
  await page.evaluate(() => window.__BB__?.setGraphics({ tier: 'low' }));
  await step(page, 0.1);
  const low = (await decor(page))?.reedsDrawn ?? 0;
  expect(low).toBeGreaterThan(0);
  expect(low).toBeLessThan(high);

  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  const park = await decor(page);
  expect(park?.reeds.length).toBeGreaterThanOrEqual(5);
  expect(park?.lilies.length).toBeGreaterThanOrEqual(1);
  const benches = await page.evaluate(() => window.__BB__?.props('bench') ?? []);
  expect(benches.length).toBeGreaterThan(0);
  const auto = park?.reeds.filter((r) => !r.manual) ?? [];
  const near = Math.min(...auto.flatMap((r) => benches.map((b) => Math.hypot(r.x - b.x, r.z - b.z))));
  expect(near).toBeGreaterThan(1.4);
});

test('interior tanpa hiasan alam', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('kos_a'));
  const d = await decor(page);
  expect(d?.flowers).toEqual([]);
  expect(d?.rocks).toEqual([]);
  expect(d?.reeds).toEqual([]);
  expect(d?.lilies).toEqual([]);
});

test('kerapatan bunga ikut tingkat kualitas seperti rumput', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.manualTime(true);
    await window.__BB__?.setGraphics({ tier: 'high' });
  });
  await step(page, 0.1);
  const high = (await decor(page))?.drawn ?? 0;
  await page.evaluate(() => window.__BB__?.setGraphics({ tier: 'low' }));
  await step(page, 0.1);
  const low = (await decor(page))?.drawn ?? 0;
  expect(low).toBeGreaterThan(0);
  expect(low).toBeLessThan(high * 0.6);
});

for (const [name, area, x, y, zoom] of [
  ['hiasan-bunga-rumah', 'sandbox', 9.5, 12.5, 0.55],
  ['hiasan-batu-tebing', 'sandbox', 9, 21.5, 0.8],
  ['hiasan-teratai-kolam', 'sandbox', 31, 19, 0.9],
  ['hiasan-kolam-taman', 'buahbatu', 39, 28, 1.2],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    const p = spot(area, x, y);
    await page.evaluate(
      async ([a, s, px, py, z]) => {
        await window.__BB__?.enterArea(a, s);
        window.__BB__?.placePlayer(px, py, 's');
        window.__BB__?.setCamera({ yaw: 0, zoom: z });
        await window.__BB__?.freeze(true);
      },
      [p.area, p.spawn, p.x, p.y, zoom] as const,
    );
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
