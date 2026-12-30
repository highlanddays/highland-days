import type { Page } from '@playwright/test';
import { manual, step } from './clock';
import { expect, pulau, test } from './fixtures';

const chunkOf = (x: number, z: number) => `${String(Math.floor(x / 64))}:${String(Math.floor(z / 64))}`;
const ahead = (x: number, z: number) => [-1, 0, 1].map((d) => chunkOf(x + 64, z + d * 64));
const slicer = (page: Page) => page.evaluate(() => window.__BB__?.slicer() ?? null);

test.describe('gerak mulus tanpa patah-patah (P1B-36a)', () => {
  test('potongan peta baru dibangun dicicil per frame, tanah di sekitar pemain selalu sudah jadi', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    await manual(page);
    await page.evaluate(
      async ([x, y]) => {
        await window.__BB__?.enterArea('bandung', 'start');
        window.__BB__?.placePlayer(x, y, 'e');
        window.__BB__?.setCamera({ yaw: 0 });
        await window.__BB__?.settle();
        window.__BB__?.resetSlicer();
      },
      pulau(180, 172),
    );
    await page.keyboard.down('KeyD');
    let missing = 0;
    for (let i = 0; i < 80; i++) {
      await step(page, 0.25);
      const p = await page.evaluate(() => window.__BB__?.player() ?? null);
      const meshes = await page.evaluate(() => window.__BB__?.stream()?.meshes ?? []);
      if (p && !meshes.includes(chunkOf(p.x, p.y))) missing++;
    }
    await page.keyboard.up('KeyD');
    await expect
      .poll(async () => [(await slicer(page))?.pending, await page.evaluate(() => window.__BB__?.stream()?.building)], { timeout: 30_000 })
      .toEqual([0, 0]);
    const s = await slicer(page);
    expect(missing).toBe(0);
    expect(s?.done).toBeGreaterThanOrEqual(3);
    expect(s?.steps ?? 0).toBeGreaterThanOrEqual((s?.done ?? 0) * 10);
    const end = await page.evaluate(() => window.__BB__?.player() ?? null);
    expect(await page.evaluate(() => window.__BB__?.stream()?.meshes ?? [])).toEqual(
      expect.arrayContaining(ahead(end?.x ?? 0, end?.y ?? 0)),
    );
  });

  test('material tidak dihitung ulang tiap frame: transparan dua sisi digambar sekali, bayangan instanced & karakter terpisah', async ({
    game: { page },
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali');
    for (const [x, y] of [[0, 0], pulau(197, 204.5)] as const) {
      await page.evaluate(
        async ({ px, py }) => {
          if (px === 0) await window.__BB__?.enterArea('bandung', 'start');
          else window.__BB__?.placePlayer(px, py, 'w');
          await window.__BB__?.settle();
        },
        { px: x, py: y },
      );
      const audit = await page.evaluate(() => window.__BB__?.passAudit());
      expect(audit?.twoPass).toEqual([]);
      expect(audit?.sharedDepth).toEqual([]);
      expect(await page.evaluate(() => window.__BB__?.materialChurn(4))).toEqual([]);
    }
    const { carts } = (await page.evaluate(() => window.__BB__?.trees())) ?? { carts: null };
    expect(carts?.total).toBeGreaterThan(0);
  });

  test('tubuh pemain, efek & prop yang dibangun setelah muat sudah dikompilasi saat area dimuat, tidak menyentak di frame pertama', async ({
    game: { page },
  }) => {
    test.setTimeout(120_000);
    const room = await page.evaluate(() => window.__BB__?.enterArea('kos_a', 'pintu'));
    expect(room?.cold).toEqual([]);
    const town = await page.evaluate(() => window.__BB__?.enterArea('bandung', 'start'));
    expect(town?.cold).toEqual([]);
    const hills = await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
    expect(hills?.cold).toEqual([]);
  });
});
