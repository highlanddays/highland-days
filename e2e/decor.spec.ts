import type { Page } from '@playwright/test';
import { step } from './clock';
import { expect, test } from './fixtures';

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

test('interior tanpa hiasan alam', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('kos_a'));
  const d = await decor(page);
  expect(d?.flowers).toEqual([]);
  expect(d?.rocks).toEqual([]);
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

for (const [name, x, y, zoom] of [
  ['hiasan-bunga-rumah', 9.5, 12.5, 0.55],
  ['hiasan-batu-tebing', 9, 21.5, 0.8],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, z]) => {
        await window.__BB__?.enterArea('sandbox');
        window.__BB__?.placePlayer(px, py, 's');
        window.__BB__?.setCamera({ yaw: 0, zoom: z });
        window.__BB__?.freeze(true);
      },
      [x, y, zoom] as const,
    );
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
