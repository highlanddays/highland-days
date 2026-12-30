import type { Page } from '@playwright/test';
import { TIER_BUDGET, TIERS } from '../src/config/graphics';
import { KAWASAN } from '../src/config/world';
import { hold, manual, step, until } from './clock';
import { expect, test } from './fixtures';

const at = (x: number, y: number): [number, number] => [KAWASAN.air_panas.x + x, KAWASAN.air_panas.z + y];
const needs = (page: Page) => page.evaluate(() => window.__BB__?.getState().players.A.needs ?? null);
const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

test('pemandian air panas: tiga kolam beruap; masuk kolam = Berendam, keluar = berhenti (P1B-37b2b2b2b1)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'air_panas'));
  const water = await page.evaluate(() => window.__BB__?.water());
  expect(water?.springs).toBe(3);
  expect(water?.steam).toBeGreaterThan(10);
  expect(water?.waterfalls).toBe(2);
  const status = page.getByTestId('energy-status');
  await expect(status).toHaveCount(0);

  const [x, y] = at(25, 56);
  await page.evaluate(([px, py]) => window.__BB__?.placePlayer(px, py, 'n'), [x, y] as const);
  await page.keyboard.down('KeyW');
  expect(await until(page, async () => (await needs(page))?.soaking === true, 4)).toBe(true);
  await page.keyboard.up('KeyW');
  expect((await page.evaluate(() => window.__BB__?.water()))?.inWater).toBe(true);
  await expect(status).toHaveText('Berendam');
  await hold(page, ['KeyS'], 2.5);
  await step(page, 0.2);
  expect((await needs(page))?.soaking).toBe(false);
  await expect(status).toHaveCount(0);
});

test('jalan batu menanjak: dari gerbang bisa berjalan sampai tepi kolam teratas', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'air_panas'));
  const [x, y] = at(39, 50);
  await page.evaluate(([px, py]) => window.__BB__?.placePlayer(px, py, 'n'), [x, y] as const);
  const low = await page.evaluate(([px, py]) => window.__BB__?.ground(px, py) ?? 0, [x, y] as const);
  await page.keyboard.down('KeyW');
  expect(await until(page, async () => ((await player(page))?.y ?? 0) < at(0, 32)[1], 18)).toBe(true);
  await page.keyboard.up('KeyW');
  await page.evaluate(([px, py]) => window.__BB__?.placePlayer(px, py, 'n'), at(35.5, 28));
  await page.keyboard.down('KeyW');
  expect(await until(page, async () => ((await player(page))?.y ?? 0) < at(0, 17)[1], 13)).toBe(true);
  await page.keyboard.up('KeyW');
  const p = await player(page);
  const high = await page.evaluate(([px, py]) => window.__BB__?.ground(px, py) ?? 0, [p?.x ?? 0, p?.y ?? 0] as const);
  expect(high - low).toBeGreaterThan(3.5);
});

test('pemandian tetap di anggaran gambar tiap tingkat kualitas', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali per tingkat');
  test.setTimeout(180_000);
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'air_panas'));
  for (const tier of TIERS)
    for (const [x, y, yaw] of [
      [25, 60, 0],
      [37, 50, 0.6],
      [34, 17, Math.PI],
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
  for (const [name, x, y, yaw, facing] of [
    ['air-panas', 25, 60, 0, 'n'],
    ['air-panas-samping', 37, 50, 0.6, 'n'],
  ] as const)
    test(`snapshot ${name}`, async ({ game: { page } }) => {
      await page.evaluate(
        async ([px, py, cy, f]) => {
          await window.__BB__?.enterArea('bandung', 'air_panas');
          window.__BB__?.placePlayer(px, py, f);
          window.__BB__?.setCamera({ yaw: cy, zoom: 1 });
          await window.__BB__?.freeze(true);
        },
        [...at(x, y), yaw, facing] as const,
      );
      await expect(page).toHaveScreenshot(`${name}.png`);
    });
});
