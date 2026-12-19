import { expect, lembang, test } from './fixtures';

test('perabot jalan memakai model 3D berlisensi, bukan rakitan kotak (P1B-35c1)', async ({ game: { page } }) => {
  await page.evaluate(async (at) => {
    await window.__BB__?.enterArea('bandung', 'lembang');
    window.__BB__?.placePlayer(at[0], at[1], 's');
  }, lembang(13, 24));
  const high = (await page.evaluate(() => window.__BB__?.trees().street)) ?? {};
  expect(high.fence).toBeGreaterThan(0);
  expect(high.sign).toBeGreaterThan(0);
  expect(high.notice).toBeGreaterThan(0);
  await page.evaluate(() => window.__BB__?.placePlayer(238, 227, 'n'));
  const low = (await page.evaluate(() => window.__BB__?.trees().street)) ?? {};
  expect(low.bench).toBeGreaterThan(0);
});

for (const [name, x, y, yaw, zoom] of [
  ['perabot-jalan-kebun-lembang', ...lembang(12, 24.5), 0.2, 0.75],
  ['bangku-taman-buahbatu', 238, 227.5, -0.4, 0.6],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, cy, cz]) => {
        const api = window.__BB__;
        await api?.enterArea('bandung');
        api?.setWorldTime(api.worldTimeAt(2, 10, 0));
        api?.placePlayer(px, py, 'n');
        api?.setCamera({ yaw: cy, zoom: cz });
      },
      [x, y, yaw, zoom] as const,
    );
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
