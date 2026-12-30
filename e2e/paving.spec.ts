import { expect, pulau, test } from './fixtures';

for (const [name, x, y, hour, yaw, zoom] of [
  ['paving-plaza-braga-dekat', 168, 176, 10, 0.6, 0.5],
  ['paving-parkir-minimarket', 157, 175.2, 15, 3.14, 0.8],
  ['paving-plaza-ujung-jalan', 95, 167, 9, -0.8, 0.7],
] as const)
  test(`snapshot ${name} (P1B-07c)`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, h, cy, cz]) => {
        const api = window.__BB__;
        await api?.enterArea('bandung');
        api?.setWorldTime(api.worldTimeAt(2, h, 0));
        api?.placePlayer(px, py, 's');
        api?.setCamera({ yaw: cy, zoom: cz });
      },
      [...pulau(x, y), hour, yaw, zoom] as const,
    );
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
