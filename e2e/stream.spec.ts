import type { Page } from '@playwright/test';
import { manual, step } from './clock';
import { expect, test } from './fixtures';

const stream = (page: Page) => page.evaluate(() => window.__BB__?.stream() ?? null);
const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);
const chunkOf = (x: number, z: number) => `${String(Math.floor(x / 64))}:${String(Math.floor(z / 64))}`;

test.describe('pulau streaming per chunk (P1B-09b)', () => {
  test('masuk pulau: cincin 3×3 di sekitar titik muncul langsung jadi, tanpa layar loading per chunk', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    await manual(page);
    await page.evaluate(() => window.__BB__?.enterArea('bandung', 'start'));
    await step(page, 0.2);
    const s = await stream(page);
    expect(s?.meshes).toEqual(['1:1', '1:2', '1:3', '2:1', '2:2', '2:3', '3:1', '3:2', '3:3']);
    expect(s?.data).toBe(25);
    expect(await page.evaluate(() => window.__BB__?.props('sign').length)).toBeGreaterThan(0);
  });

  test('berjalan menyeberang batas chunk: chunk di depan sudah jadi sebelum diinjak', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    await manual(page);
    await page.evaluate(async () => {
      await window.__BB__?.enterArea('bandung', 'start');
      window.__BB__?.placePlayer(180, 172, 'e');
      window.__BB__?.setCamera({ yaw: 0 });
    });
    await page.keyboard.down('KeyD');
    let missing = 0;
    for (let i = 0; i < 40; i++) {
      await step(page, 0.25);
      const p = await player(page);
      const s = await stream(page);
      if (p && !s?.meshes.includes(chunkOf(p.x, p.y))) missing++;
    }
    await page.keyboard.up('KeyD');
    const end = await player(page);
    expect(end?.x).toBeGreaterThan(192);
    expect(missing).toBe(0);
    const s = await stream(page);
    expect(s?.meshes).toEqual(expect.arrayContaining(['4:1', '4:2', '4:3']));
    expect(s?.built).toBeGreaterThan(9);
  });

  test('pindah jauh: cincin baru dibangun bertahap, chunk lama dibuang (LRU) supaya memori tetap terbatas', async ({
    game: { page },
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    await manual(page);
    await page.evaluate(async () => {
      await window.__BB__?.enterArea('bandung', 'start');
      window.__BB__?.placePlayer(96, 240, 's');
    });
    for (let i = 0; i < 12; i++) await step(page, 0.1);
    const s = await stream(page);
    expect(s?.meshes).toEqual(expect.arrayContaining(['0:2', '0:3', '0:4', '1:2', '1:3', '1:4', '2:2', '2:3', '2:4']));
    expect(s?.meshes.length).toBeLessThanOrEqual(12);
    expect(s?.dropped).toBeGreaterThan(0);
  });

  test('anggaran segitiga ≤ 400 rb di Seimbang saat kamera terjauh di pulau (ADR-039)', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    await manual(page);
    await page.evaluate(async () => {
      await window.__BB__?.setGraphics({ tier: 'balanced' });
      await window.__BB__?.enterArea('bandung', 'start');
      window.__BB__?.setCamera({ yaw: 0, zoom: 1.7 });
    });
    await step(page, 0.3);
    const stats = await page.evaluate(() => window.__BB__?.renderStats());
    expect(stats?.triangles).toBeGreaterThan(0);
    expect(stats?.triangles).toBeLessThanOrEqual(400_000);
  });
});
