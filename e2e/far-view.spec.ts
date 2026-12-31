import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { TIER_BUDGET, TIERS } from '../src/config/graphics';
import { FAR_VIEW, WORLD_VECTOR } from '../src/config/world';
import { regionsNear } from '../src/world/far/logic';
import { manual, step } from './clock';
import { expect, pulau, test } from './fixtures';

test.use({ camera: 'follow' });

const sight = (page: Page) => page.evaluate(() => window.__BB__?.sight() ?? null);

const inReach = (x: number, y: number, side: number): string[] => {
  const s = WORLD_VECTOR.chunk;
  const out: string[] = [];
  for (let cz = 0; cz * s < side; cz++)
    for (let cx = 0; cx * s < side; cx++) {
      const dx = Math.max(cx * s - x, 0, x - (cx + 1) * s);
      const dz = Math.max(cz * s - y, 0, y - (cz + 1) * s);
      if (Math.hypot(dx, dz) <= FAR_VIEW.cameraFar + s) out.push(`${String(cx)}:${String(cz)}`);
    }
  return out;
};

async function look(page: Page, x: number, y: number, yaw: number, facing: 'n' | 's' = 'n') {
  await manual(page);
  await page.evaluate(
    async ([px, py, turn, face]) => {
      const api = window.__BB__;
      await api?.enterArea('bandung');
      api?.placePlayer(px, py, face);
      api?.setCamera({ yaw: turn, zoom: 1 });
      api?.setWorldTime(api.worldTimeAt(2, 10, 0));
      await api?.settle();
    },
    [...pulau(x, y), yaw, facing] as const,
  );
  await step(page, 0.2);
}

test('kamera rendah ala GTA SA memandang cakrawala: medan jauh mengisi seluruh jangkauan kamera tanpa lubang (P1B-31b1, P1B-37b2b2a)', async ({
  game: { page },
}) => {
  await look(page, 172, 168, 0);
  const s = await sight(page);
  const near = (await page.evaluate(() => window.__BB__?.stream()?.meshes)) ?? [];
  expect(s?.low).toBe(true);
  expect(s?.fov).toBe(50);
  expect(s?.far).toBeGreaterThanOrEqual(400);
  expect(s?.fog).toBeGreaterThanOrEqual(250);
  expect(s?.above).toBeGreaterThan(0.5);
  expect(s?.inside).toBe(false);
  const side = (JSON.parse(readFileSync('public/assets/world/bandung.json', 'utf8')) as { width: number }).width;
  expect([...new Set([...near, ...(s?.shown ?? [])])].sort()).toEqual(inReach(...pulau(172, 168), side).sort());
  const span = { cols: Math.ceil(side / FAR_VIEW.region), rows: Math.ceil(side / FAR_VIEW.region), size: FAR_VIEW.region };
  const keys = (reach: number) => regionsNear(span, ...pulau(172, 168), reach).map((c) => `${String(c.cx)}:${String(c.cz)}`);
  expect(s?.fine ?? []).toEqual(expect.arrayContaining(keys(FAR_VIEW.fineReach)));
  expect(keys(FAR_VIEW.keepReach)).toEqual(expect.arrayContaining(s?.fine ?? []));
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('cakrawala-braga.png');
});

test('memandang ke laut dari pantai: laut menyambung sampai cakrawala, kamera di atas air (P1B-31b1)', async ({ game: { page } }) => {
  await look(page, 208, 284, Math.PI, 's');
  expect((await sight(page))?.above).toBeGreaterThan(0.5);
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('cakrawala-laut.png');
});

test('membelakangi bangunan: kamera ditarik mendekat, tidak masuk ke dalam dinding (P1B-31b1)', async ({ game: { page } }) => {
  await look(page, 196, 149.6, Math.PI, 's');
  const s = await sight(page);
  expect(s?.inside).toBe(false);
  expect(s?.above).toBeGreaterThan(0.5);
});

test('mode Kamera: Tetap kembali ke tampilan atas klasik, medan jauh tetap menutup lereng di luar cincin (P1B-31b1, ADR-093)', async ({
  game: { page },
}) => {
  await page.locator('.settings-button').click();
  await page.locator('[data-setting="camera"][data-value="fixed"]').click();
  await page.keyboard.press('Escape');
  await look(page, 172, 168, 0);
  const s = await sight(page);
  expect(s?.low).toBe(false);
  expect(s?.fov).toBe(30);
  expect(s?.shown.length).toBeGreaterThan(0);
});

for (const tier of TIERS)
  test(`kamera rendah tetap di anggaran draw call & segitiga di kualitas ${tier} (P1B-31b1)`, async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(360_000);
    await manual(page);
    await page.evaluate(() => window.__BB__?.enterArea('bandung', 'start'));
    for (const [x, y, yaw] of [
      [168, 176, 0.6],
      [150, 120, 0.6],
      [120, 230, 0.6],
      [200, 280, 0.6],
      [228, 213, 0.6],
      [226, 141, 0.6],
      [160, 92, 0.6],
      [168, 176, Math.PI],
    ] as const) {
      await page.evaluate(
        async ([t, px, py, turn]) => {
          await window.__BB__?.setGraphics({ tier: t });
          window.__BB__?.placePlayer(px, py, 's');
          window.__BB__?.setCamera({ yaw: turn, zoom: 1 });
        },
        [tier, ...pulau(x, y), yaw] as const,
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

test('benda dekat muncul dengan pudar halus saat berjalan, bukan tiba-tiba; teleport tanpa transisi (P1B-31c2)', async ({
  game: { page },
}) => {
  await manual(page);
  await page.evaluate(
    async ([x, y]) => {
      const api = window.__BB__;
      await api?.setGraphics({ tier: 'low' });
      await api?.enterArea('bandung');
      api?.placePlayer(x, y, 'e');
      api?.setCamera({ yaw: -Math.PI / 2, zoom: 1 });
      await api?.settle();
    },
    pulau(212, 141.3),
  );
  await step(page, 0.5);
  const before = await page.evaluate(() => window.__BB__?.reveals() ?? null);
  await page.evaluate(([x, y]) => window.__BB__?.placePlayer(x, y, 's'), pulau(150, 120));
  await step(page, 0.5);
  const jumped = await page.evaluate(() => window.__BB__?.reveals() ?? null);
  expect(jumped?.started).toBe(before?.started);
  expect(jumped?.active).toBe(0);
  await page.evaluate(([x, y]) => window.__BB__?.placePlayer(x, y, 'e'), pulau(212, 141.3));
  await step(page, 0.5);
  const start = (await page.evaluate(() => window.__BB__?.reveals() ?? null))?.started ?? 0;
  let fading = 0;
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 60; i++) {
    await step(page, 0.1);
    fading = Math.max(fading, (await page.evaluate(() => window.__BB__?.reveals().active)) ?? 0);
  }
  await page.keyboard.up('KeyW');
  const walked = await page.evaluate(() => window.__BB__?.reveals() ?? null);
  expect(walked?.started ?? 0).toBeGreaterThan(start);
  expect(fading).toBeGreaterThan(0);
  await step(page, 1);
  expect((await page.evaluate(() => window.__BB__?.reveals() ?? null))?.active).toBe(0);
});
