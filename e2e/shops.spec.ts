import type { Page } from '@playwright/test';
import { hold, manual } from './clock';
import { expect, pulau, test } from './fixtures';

const [, OZ] = pulau(0, 0);

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);
const roadZ = (x: number) => 168 + (x - 126) * 0.05;

async function walkFrom(page: Page, x: number, y: number, keys: string[], seconds: number) {
  await page.evaluate(([px, py]) => window.__BB__?.placePlayer(px, py, 'n'), pulau(x, y));
  await hold(page, keys, seconds);
  return player(page);
}

test('ruko & minimarket: pemain berhenti di selasar/teras, tidak menembus bangunan (P1B-25b1)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('bandung'));
  const north = await walkFrom(page, 135.6, roadZ(135.6), ['KeyW'], 6);
  expect(north?.y).toBeGreaterThan(OZ + 164.6);
  expect(north?.y).toBeLessThan(OZ + 166.6);
  const south = await walkFrom(page, 134.8, roadZ(134.8), ['KeyS'], 6);
  expect(south?.y).toBeLessThan(OZ + 173.2);
  expect(south?.y).toBeGreaterThan(OZ + 171.2);
  const market = await walkFrom(page, 157, roadZ(157), ['KeyS'], 7);
  expect(market?.y).toBeLessThan(OZ + 176.1);
  expect(market?.y).toBeGreaterThan(OZ + 174.4);
});

for (const [name, x, y, hour, yaw, zoom, night] of [
  ['ruko-deret-ujung', 145, 169, 10, -1.4, 1.3, false],
  ['minimarket-malam', 157, 170.5, 21, 3.14, 1.5, true],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, h, cy, cz]) => {
        const api = window.__BB__;
        await api?.enterArea('bandung');
        api?.setWorldTime(api.worldTimeAt(2, h, 0));
        api?.placePlayer(px, py, 's');
        api?.setCamera({ yaw: cy, zoom: cz });
        await api?.settle();
      },
      [...pulau(x, y), hour, yaw, zoom] as const,
    );
    await expect.poll(async () => (await page.evaluate(() => window.__BB__?.glow().level)) ?? -1).toBe(night ? 1 : 0);
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
