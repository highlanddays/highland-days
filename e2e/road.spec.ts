import { buahbatu, expect, test } from './fixtures';

for (const [name, x, y, yaw, zoom] of [
  ['jalan-buahbatu', 26, 14, 0.7, 1.5],
  ['jalan-ujung-barat', 3, 14.5, -0.9, 1.6],
  ['tepi-utara', 22, 4, 0, 1.6],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, cy, cz]) => {
        await window.__BB__?.enterArea('bandung', 'buahbatu');
        window.__BB__?.placePlayer(px, py, 's');
        window.__BB__?.setCamera({ yaw: cy, zoom: cz });
        await window.__BB__?.freeze(true);
      },
      [...buahbatu(x, y), yaw, zoom] as const,
    );
    await expect(page).toHaveScreenshot(`${name}.png`);
  });

test('snapshot setapak tanah berhenti di tepi jalan aspal (P1B-12)', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('bandung');
    window.__BB__?.placePlayer(123, 173, 'n');
    window.__BB__?.setCamera({ zoom: 1.4, yaw: 0.5 });
    await window.__BB__?.freeze(true);
  });
  await expect(page).toHaveScreenshot('setapak-ke-aspal.png');
});

test('snapshot jalan Braga–Buahbatu bebas rumah (P1B-38)', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('bandung');
    window.__BB__?.placePlayer(177, 179.5, 'e');
    window.__BB__?.setCamera({ yaw: 0.8, zoom: 1.6 });
    await window.__BB__?.freeze(true);
  });
  await expect(page).toHaveScreenshot('jalan-braga-buahbatu.png');
});
