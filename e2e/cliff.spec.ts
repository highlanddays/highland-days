import type { Page } from '@playwright/test';
import { TERRAIN_SHAPE } from '../src/config/world';
import { expect, lembang, test } from './fixtures';

const terrain = (page: Page, area: string) =>
  page.evaluate(async (a) => {
    await window.__BB__?.enterArea(a);
    return window.__BB__?.terrain() ?? null;
  }, area);

test('medan luar ruangan + pinggir peta memakai satu material tanah PBR & tetap dalam anggaran', async ({ game: { page } }) => {
  for (const area of ['buahbatu', 'sandbox']) {
    const t = await terrain(page, area);
    expect(t).toMatchObject({ material: 'ground', skirt: 'ground', meshes: TERRAIN_SHAPE.budget.meshes });
    expect(t?.triangles).toBeGreaterThan(0);
    expect(t?.triangles).toBeLessThanOrEqual(TERRAIN_SHAPE.budget.triangles);
  }
  const inside = await terrain(page, 'kos_a');
  expect(inside).toMatchObject({ material: 'ground', skirt: null, meshes: 1 });
});

for (const [name, x, y, yaw, zoom] of [
  ['tebing-batu-alami', 44, 6, -0.6, 1],
  ['lembang-menyatu-pulau', 22.5, 1.5, Math.PI, 1.7],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, cy, cz]) => {
        await window.__BB__?.enterArea('bandung', 'lembang');
        window.__BB__?.placePlayer(px, py, 'n');
        window.__BB__?.setCamera({ zoom: cz, yaw: cy });
        window.__BB__?.freeze(true);
      },
      [...lembang(x, y), yaw, zoom] as const,
    );
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
