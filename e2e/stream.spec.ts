import type { Page } from '@playwright/test';
import { TIER_BUDGET, TIERS } from '../src/config/graphics';
import { manual, step } from './clock';
import { expect, pulau, test } from './fixtures';

const stream = (page: Page) => page.evaluate(() => window.__BB__?.stream() ?? null);
const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);
const chunkOf = (x: number, z: number) => `${String(Math.floor(x / 64))}:${String(Math.floor(z / 64))}`;
const ring = (x: number, z: number, dx = [-1, 0, 1]) => dx.flatMap((i) => [-1, 0, 1].map((j) => chunkOf(x + i * 64, z + j * 64))).sort();
const [OX] = pulau(0, 0);

test.describe('pulau streaming per chunk (P1B-09b)', () => {
  test('masuk pulau: cincin 3×3 di sekitar titik muncul langsung jadi, tanpa layar loading per chunk', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(360_000);
    await manual(page);
    await page.evaluate(() => window.__BB__?.enterArea('bandung', 'start'));
    await step(page, 0.2);
    const s = await stream(page);
    const p = await player(page);
    expect([...(s?.meshes ?? [])].sort()).toEqual(ring(p?.x ?? 0, p?.y ?? 0));
    expect(s?.data).toBe(25);
    expect(await page.evaluate(() => window.__BB__?.props('sign').length)).toBeGreaterThan(0);
  });

  test('berjalan menyeberang batas chunk: chunk di depan sudah jadi sebelum diinjak', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    await manual(page);
    await page.evaluate(
      async ([x, y]) => {
        await window.__BB__?.enterArea('bandung', 'start');
        window.__BB__?.placePlayer(x, y, 'e');
        window.__BB__?.setCamera({ yaw: 0 });
      },
      pulau(180, 172),
    );
    await page.keyboard.down('KeyD');
    let missing = 0;
    for (let i = 0; i < 80; i++) {
      await step(page, 0.25);
      const p = await player(page);
      const s = await stream(page);
      if (p && !s?.meshes.includes(chunkOf(p.x, p.y))) missing++;
    }
    await page.keyboard.up('KeyD');
    const end = await player(page);
    expect(end?.x).toBeGreaterThan(OX + 192);
    expect(missing).toBe(0);
    await expect
      .poll(async () => (await stream(page))?.meshes, { timeout: 30_000 })
      .toEqual(expect.arrayContaining(ring(end?.x ?? 0, end?.y ?? 0, [1])));
    expect((await stream(page))?.built).toBeGreaterThan(9);
  });

  test('pindah jauh: cincin baru dibangun bertahap, chunk lama dibuang (LRU) supaya memori tetap terbatas', async ({
    game: { page },
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    await manual(page);
    await page.evaluate(
      async ([x, y]) => {
        await window.__BB__?.enterArea('bandung', 'start');
        window.__BB__?.placePlayer(x, y, 's');
      },
      pulau(96, 240),
    );
    for (let i = 0; i < 12; i++) await step(page, 0.1);
    await page.evaluate(() => window.__BB__?.settle());
    const s = await stream(page);
    expect(s?.meshes).toEqual(expect.arrayContaining(ring(...pulau(96, 240))));
    expect(s?.meshes.length).toBeLessThanOrEqual(12);
    expect(s?.dropped).toBeGreaterThan(0);
  });

  test('anggaran draw call & segitiga per tingkat kualitas, kamera terjauh, di beberapa desa; waktu frame Rendah ≤ Tinggi (ADR-039, P1B-11d)', async ({
    game: { page },
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(480_000);
    await manual(page);
    await page.evaluate(() => window.__BB__?.enterArea('bandung', 'start'));
    const villages = [
      [168, 176],
      [150, 120],
      [120, 230],
      [200, 280],
      [228, 213],
      [226, 141],
      [160, 92],
    ] as const;
    for (const tier of TIERS)
      for (const [x, y] of villages) {
        await page.evaluate(
          async ([t, px, py]) => {
            await window.__BB__?.setGraphics({ tier: t });
            window.__BB__?.placePlayer(px, py, 's');
          },
          [tier, ...pulau(x, y)] as const,
        );
        await step(page, 0.1);
        await page.evaluate(() => window.__BB__?.settle());
      }
    const frame: Record<string, number> = {};
    for (const tier of TIERS)
      for (const [x, y] of villages) {
        await page.evaluate(
          async ([t, px, py]) => {
            await window.__BB__?.setGraphics({ tier: t });
            window.__BB__?.placePlayer(px, py, 's');
            window.__BB__?.setCamera({ yaw: 0.6, zoom: 1.7 });
          },
          [tier, ...pulau(x, y)] as const,
        );
        for (let i = 0; i < 12; i++) await step(page, 0.1);
        await page.evaluate(() => window.__BB__?.settle());
        await step(page, 0.1);
        const stats = await page.evaluate(() => window.__BB__?.renderStats());
        expect(stats?.triangles, `${tier} di ${String(x)},${String(y)}`).toBeGreaterThan(0);
        expect(stats?.triangles, `${tier} di ${String(x)},${String(y)}`).toBeLessThanOrEqual(TIER_BUDGET[tier].triangles);
        expect(stats?.calls, `${tier} di ${String(x)},${String(y)}`).toBeLessThanOrEqual(TIER_BUDGET[tier].calls);
        frame[tier] = (frame[tier] ?? 0) + ((await page.evaluate(() => window.__BB__?.frameTime(3))) ?? 0);
      }
    test.info().annotations.push({ type: 'waktu frame (ms, jumlah 6 titik)', description: JSON.stringify(frame) });
    expect(frame.low).toBeGreaterThan(0);
    expect(frame.low ?? Infinity).toBeLessThanOrEqual((frame.high ?? 0) * 1.25 + 5);
  });
});
