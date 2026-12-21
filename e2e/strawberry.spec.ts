import { countProps as count, expect, lembang, test } from './fixtures';

test('kebun stroberi Lembang: bedengan bermulsa perak & tanaman stroberi asli, ringan di HP (P1B-35c2a)', async ({ game: { page } }) => {
  await page.evaluate(
    async (at) => {
      await window.__BB__?.enterArea('bandung', 'lembang');
      window.__BB__?.placePlayer(at[0], at[1], 'n');
    },
    lembang(6, 29),
  );
  await expect.poll(() => count(page, 'strawberry_plot', 'lembang')).toBe(1);
  const materials = (await page.evaluate(() => window.__BB__?.materials())) ?? [];
  expect(materials).toContain('mulsa');
  expect((await page.evaluate(() => window.__BB__?.models()))?.failed).toEqual([]);
  const tris = await page.evaluate(() => window.__BB__?.propTriangles('strawberry_plot', { cols: 3, rows: 5 }) ?? Infinity);
  expect(tris).toBeGreaterThan(4000);
  expect(tris).toBeLessThan(7000);
  const small = await page.evaluate(() => window.__BB__?.propTriangles('strawberry_plot', { cols: 1, rows: 1 }) ?? Infinity);
  expect(small).toBeGreaterThan(250);
  expect(small).toBeLessThan(tris / 8);
});

test('snapshot kebun-stroberi-lembang', async ({ game: { page } }) => {
  await page.evaluate(
    async ([px, py]) => {
      const api = window.__BB__;
      await api?.enterArea('bandung');
      api?.setWorldTime(api.worldTimeAt(2, 10, 0));
      api?.placePlayer(px, py, 'n');
      api?.setCamera({ yaw: 0.5, zoom: 0.15 });
    },
    lembang(9.4, 27.4),
  );
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('kebun-stroberi-lembang.png');
});
