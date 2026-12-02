import type { Page } from '@playwright/test';
import { manual, step } from './clock';
import { expect, test } from './fixtures';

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

function crop(page: Page, x: number, y: number, width: number, height: number) {
  const v = page.viewportSize() ?? { width: 1280, height: 720 };
  return page.screenshot({ clip: { x: v.width * x, y: v.height * y, width: v.width * width, height: v.height * height } });
}

const differs = (a: Buffer, b: Buffer) => Buffer.compare(a, b) !== 0;

test('rumput 3D bervolume: instance per blok, bukan bidang tipis, tanpa bayangan jatuh', async ({ game: { page } }) => {
  await enterMeadow(page);
  const g = await grass(page);
  expect(g?.material).toBe('grass');
  expect(g?.instanced).toBe(true);
  expect(g?.blocks).toBeGreaterThan(1);
  expect(g?.total).toBeGreaterThan(5000);
  expect(g?.clump?.triangles).toBeGreaterThanOrEqual(50);
  expect(g?.clump?.height).toBeGreaterThan(0.9);
  expect(g?.castShadow).toBe(false);
  expect(g?.shading).toBe('soft');
});

test('kerapatan rumput ikut tingkat kualitas tanpa muat ulang', async ({ game: { page } }) => {
  await enterMeadow(page);
  await page.evaluate(() => window.__BB__?.setGraphics({ tier: 'high' }));
  await step(page, 0.1);
  const high = await grass(page);
  await page.evaluate(() => window.__BB__?.setGraphics({ tier: 'low' }));
  await step(page, 0.1);
  const low = await grass(page);
  expect(high?.drawn).toBeLessThanOrEqual(high?.total ?? 0);
  expect(low?.total).toBe(high?.total);
  expect(low?.drawn).toBeLessThan((high?.drawn ?? 0) * 0.5);
  expect(low?.drawn).toBeGreaterThan(0);
});

for (const [area, x, y] of [
  ['sandbox', 33.5, 7.5],
  ['lembang', 2, 20],
] as const)
  test(`anggaran segitiga ${area} ≤ 400 rb di Seimbang saat kamera terjauh (ADR-030)`, async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali per area');
    await manual(page);
    await page.evaluate(
      async ([a, px, py]) => {
        await window.__BB__?.setGraphics({ tier: 'balanced' });
        await window.__BB__?.enterArea(a);
        window.__BB__?.placePlayer(px, py, 's');
        window.__BB__?.setCamera({ yaw: 0, zoom: 1.7 });
      },
      [area, x, y] as const,
    );
    await step(page, 0.3);
    const g = await grass(page);
    const stats = await page.evaluate(() => window.__BB__?.renderStats());
    expect(g?.drawn).toBeLessThan(g?.total ?? 0);
    expect(stats?.triangles).toBeLessThanOrEqual(400_000);
  });

test('rumput bergoyang ditiup angin seiring waktu', async ({ game: { page } }) => {
  await enterMeadow(page);
  const before = await crop(page, 0.55, 0.58, 0.2, 0.28);
  const t0 = (await grass(page))?.time ?? 0;
  await step(page, 0.6);
  expect((await grass(page))?.time).toBeGreaterThan(t0);
  expect(differs(before, await crop(page, 0.55, 0.58, 0.2, 0.28))).toBe(true);
});

test('rumput menyibak di sekitar pemain yang lewat', async ({ game: { page } }) => {
  await enterMeadow(page);
  const p = await page.evaluate(() => window.__BB__?.player() ?? null);
  const g = await grass(page);
  expect(g?.actors[0]?.x).toBeCloseTo(p?.x ?? 0, 3);
  expect(g?.actors[0]?.z).toBeCloseTo(p?.y ?? 0, 3);
  await page.evaluate(() => window.__BB__?.freeze(true));
  const parted = await crop(page, 0.44, 0.53, 0.125, 0.17);
  await page.evaluate(() => window.__BB__?.grassPush(false));
  await step(page, 0);
  const upright = await crop(page, 0.44, 0.53, 0.125, 0.17);
  await page.evaluate(() => window.__BB__?.grassPush(true));
  expect(differs(parted, upright)).toBe(true);
});

test('padang rumput 3D', async ({ game: { page } }) => {
  await enterMeadow(page);
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('padang-rumput.png');
});
