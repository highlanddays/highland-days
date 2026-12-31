import type { Page } from '@playwright/test';
import { TIER_BUDGET, TIERS } from '../src/config/graphics';
import { KAWASAN } from '../src/config/world';
import { manual, step } from './clock';
import { expect, test } from './fixtures';

const at = (x: number, y: number): [number, number] => [KAWASAN.kawah.x + x, KAWASAN.kawah.z + y];
const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

test('kawah Tangkuban: danau beruap terlihat dari pelataran, pagar menahan pemain di bibir kawah (P1B-37b2b2b2b2)', async ({
  game: { page },
}) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'tangkuban'));
  const water = await page.evaluate(() => window.__BB__?.water());
  expect(water?.springs).toBe(3);
  expect(water?.steam).toBeGreaterThan(10);
  const [x, y] = at(50, 82.5);
  await page.evaluate(([px, py]) => window.__BB__?.placePlayer(px, py, 'n'), [x, y] as const);
  const high = await page.evaluate(([px, py]) => window.__BB__?.ground(px, py) ?? 0, [x, y] as const);
  const low = await page.evaluate(([px, py]) => window.__BB__?.ground(px, py) ?? 0, at(50, 58));
  expect(high - low).toBeGreaterThan(8);
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 60; i++) await step(page, 0.1);
  await page.keyboard.up('KeyW');
  const p = await player(page);
  expect(p?.y).toBeLessThan(y);
  expect(p?.y).toBeGreaterThan(at(0, 76.6)[1]);
});

test('kawah tetap di anggaran gambar tiap tingkat kualitas', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali per tingkat');
  test.setTimeout(180_000);
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'tangkuban'));
  for (const tier of TIERS)
    for (const [x, y, yaw] of [
      [50, 86, 0],
      [38, 86, -0.6],
      [50, 82, Math.PI],
    ] as const) {
      await page.evaluate(
        async ([t, px, py, turn]) => {
          await window.__BB__?.setGraphics({ tier: t });
          window.__BB__?.placePlayer(px, py, 'n');
          window.__BB__?.setCamera({ yaw: turn, zoom: 1 });
        },
        [tier, ...at(x, y), yaw] as const,
      );
      for (let i = 0; i < 12; i++) await step(page, 0.1);
      await page.evaluate(() => window.__BB__?.settle());
      await step(page, 0.1);
      const stats = await page.evaluate(() => window.__BB__?.renderStats());
      const where = `${tier} di ${String(x)},${String(y)}`;
      expect(stats?.triangles, where).toBeGreaterThan(0);
      expect(stats?.triangles, where).toBeLessThanOrEqual(TIER_BUDGET[tier].triangles);
      expect(stats?.calls, where).toBeLessThanOrEqual(TIER_BUDGET[tier].calls);
    }
});

test.describe('kamera mengikuti', () => {
  test.use({ camera: 'follow' });
  for (const [name, x, y, yaw] of [
    ['kawah', 50, 81, 0],
    ['kawah-samping', 38, 81.5, -0.6],
  ] as const)
    test(`snapshot ${name}`, async ({ game: { page } }) => {
      await page.evaluate(
        async ([px, py, cy]) => {
          await window.__BB__?.enterArea('bandung', 'tangkuban');
          window.__BB__?.placePlayer(px, py, 'n');
          window.__BB__?.setCamera({ yaw: cy, zoom: 1 });
          await window.__BB__?.freeze(true);
        },
        [...at(x, y), yaw] as const,
      );
      await expect(page).toHaveScreenshot(`${name}.png`);
    });
});
