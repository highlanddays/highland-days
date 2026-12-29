import { expect, test } from './fixtures';

test('lampu jalan menyala sungguhan di malam hari dekat pemain, padam siang hari, jumlah sesuai kualitas (P1B-16)', async ({
  game: { page },
}) => {
  test.setTimeout(120_000);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  const lamps = await page.evaluate(() => window.__BB__?.props('street_lamp') ?? []);
  expect(lamps.length).toBeGreaterThan(2);
  const lamp = lamps[1] ?? { x: 0, z: 0 };
  await page.evaluate(
    async ([x, z]) => {
      const api = window.__BB__;
      await api?.setGraphics({ tier: 'high' });
      api?.placePlayer(x + 5, z - 2.6, 's');
      api?.manualTime(true);
      await api?.setHour(12);
      api?.advance(0.1);
    },
    [lamp.x, lamp.z] as const,
  );
  const day = await page.evaluate(() => window.__BB__?.lamps());
  expect(day).toEqual({ lights: 6, lit: 0, heads: lamps.length, active: false });
  await page.evaluate(async () => {
    await window.__BB__?.setHour(22.8);
    window.__BB__?.advance(0.1);
  });
  const night = await page.evaluate(() => window.__BB__?.lamps());
  expect(night?.lit).toBeGreaterThanOrEqual(2);
  expect(night?.active).toBe(true);
  await page.evaluate(async () => {
    await window.__BB__?.setGraphics({ tier: 'low' });
    window.__BB__?.advance(0.1);
  });
  expect((await page.evaluate(() => window.__BB__?.lamps()))?.lights).toBe(2);
  await page.evaluate(async () => {
    await window.__BB__?.setGraphics({ tier: 'high' });
    window.__BB__?.advance(0.1);
  });
  await expect(page).toHaveScreenshot('lampu-jalan-malam.png', { timeout: 60_000 });
});
