import type { Page } from '@playwright/test';
import { manual, step, until } from './clock';
import { LEMBANG_LIFT, expect, lembang, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

test('curug terbangun tanpa error: dua di Lembang + satu di sungai pulau, satu otomatis di sungai sandbox yang jatuh dari tebing', async ({
  game: { page },
}) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  expect((await page.evaluate(() => window.__BB__?.water()))?.waterfalls).toBe(3);
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  expect((await page.evaluate(() => window.__BB__?.water()))?.waterfalls).toBe(1);
  const top = await page.evaluate(() => window.__BB__?.ground(38.5, 13.3) ?? null);
  const bottom = await page.evaluate(() => window.__BB__?.ground(35.5, 13.3) ?? null);
  expect((top ?? 0) - (bottom ?? 0)).toBeGreaterThan(0.6);
});

test('snapshot curug-sandbox', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(34.5, 15.2, 'e');
    window.__BB__?.setCamera({ yaw: 0, zoom: 1 });
    await window.__BB__?.freeze(true);
  });
  await expect(page).toHaveScreenshot('curug-sandbox.png');
});

test('sungai di dataran atas: bisa diarungi, tapi tidak bisa ikut jatuh lewat tebing air terjun', async ({ game: { page } }) => {
  await manual(page);
  const [sx, sy] = lembang(14.6, 6.75);
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung', 'lembang');
      window.__BB__?.placePlayer(x, y, 's');
    },
    [sx, sy] as const,
  );
  await step(page, 0.1);
  expect((await page.evaluate(() => window.__BB__?.water()))?.inWater).toBe(true);
  const ground = await page.evaluate(([x, y]) => window.__BB__?.ground(x, y) ?? null, [sx, sy] as const);
  expect(ground).toBeGreaterThan(LEMBANG_LIFT + 0.3);
  await page.keyboard.down('KeyS');
  expect(await until(page, async () => ((await player(page))?.y ?? 0) > lembang(0, 7.3)[1], 3)).toBe(true);
  await step(page, 1);
  const p = await player(page);
  await page.keyboard.up('KeyS');
  expect(p?.y).toBeLessThan(lembang(0, 8)[1]);
});

for (const [name, x, y, yaw, zoom] of [
  ['curug-lembang', 15.6, 13.2, 0, 1.35],
  ['curug-samping', 19.5, 11.5, 0.6, 1.1],
  ['anak-sungai-ke-danau', 3, 11.2, -0.7, 1.6],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, cy, cz]) => {
        await window.__BB__?.enterArea('bandung', 'lembang');
        window.__BB__?.placePlayer(px, py, 'n');
        window.__BB__?.setCamera({ yaw: cy, zoom: cz });
        await window.__BB__?.freeze(true);
      },
      [...lembang(x, y), yaw, zoom] as const,
    );
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
