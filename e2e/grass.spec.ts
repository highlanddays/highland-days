import type { Page } from '@playwright/test';
import { manual, step } from './clock';
import { expect, spot, test } from './fixtures';

const grass = (page: Page) => page.evaluate(() => window.__BB__?.grass() ?? null);

async function enterMeadow(page: Page, x = 33.5, y = 7.5) {
  await manual(page);
  await page.evaluate(
    async ([px, py]) => {
      await window.__BB__?.enterArea('sandbox');
      window.__BB__?.placePlayer(px, py, 's');
      window.__BB__?.setCamera({ yaw: 0, zoom: 0.7 });
    },
    [x, y] as const,
  );
  await step(page, 0.5);
}

test('padang cukup tekstur tanah rumput: tanpa gerumbul rumput 3D, tumbuhan 3D lain tetap ada (P1B-07a4a)', async ({ game: { page } }) => {
  await enterMeadow(page);
  const g = await grass(page);
  expect(g?.blocks).toBe(0);
  const t = await page.evaluate(() => window.__BB__?.terrain() ?? null);
  expect(t?.material).toBe('ground');
  expect(t?.layers).toBeGreaterThan(1);
  const d = await page.evaluate(() => window.__BB__?.decor() ?? null);
  expect(d?.flowers.length).toBeGreaterThan(0);
});

for (const [area, x, y] of [
  ['sandbox', 33.5, 7.5],
  ['lembang', 2, 20],
] as const)
  test(`anggaran segitiga ${area} ≤ 400 rb di Seimbang saat kamera terjauh (ADR-030)`, async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali per area');
    await manual(page);
    const p = spot(area, x, y);
    await page.evaluate(
      async ([a, s, px, py]) => {
        await window.__BB__?.setGraphics({ tier: 'balanced' });
        await window.__BB__?.enterArea(a, s);
        window.__BB__?.placePlayer(px, py, 's');
        window.__BB__?.setCamera({ yaw: 0, zoom: 1.7 });
      },
      [p.area, p.spawn, p.x, p.y] as const,
    );
    await step(page, 0.3);
    const stats = await page.evaluate(() => window.__BB__?.renderStats());
    expect(stats?.triangles).toBeLessThanOrEqual(400_000);
  });

test('angin & menyibak tetap berjalan untuk bunga dan alang-alang', async ({ game: { page } }) => {
  await enterMeadow(page);
  const t0 = (await grass(page))?.time ?? 0;
  await step(page, 0.6);
  const g = await grass(page);
  const p = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(g?.time).toBeGreaterThan(t0);
  expect(g?.push).toBe(true);
  expect(g?.actors[0]?.x).toBeCloseTo(p?.x ?? 0, 3);
  expect(g?.actors[0]?.z).toBeCloseTo(p?.y ?? 0, 3);
});

test('padang rumput', async ({ game: { page } }) => {
  await enterMeadow(page);
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('padang-rumput.png');
});
