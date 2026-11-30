import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const grid = (page: Page) => page.evaluate(() => window.__BB__?.grid() ?? null);

test('grid tersembunyi saat tangan kosong, tombol G (mode dekor) memunculkan & menyembunyikannya', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(20.5, 20.5, 'e');
  });
  await expect.poll(async () => (await grid(page))?.visible).toBe(false);
  await page.keyboard.press('KeyG');
  await expect.poll(async () => (await grid(page))?.mode).toBe('decor');
  expect(await grid(page)).toMatchObject({ visible: true, target: { x: 21, y: 20 }, center: { x: 20, y: 20 } });
  await page.keyboard.press('KeyG');
  await expect.poll(async () => (await grid(page))?.visible).toBe(false);
});

test('petak sasaran mengikuti pemain & menandai ladang untuk benih', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(25.5, 8.5, 'e');
    window.__BB__?.setHeld('seed');
  });
  await expect.poll(async () => (await grid(page))?.target).toEqual({ x: 26, y: 8 });
  expect((await grid(page))?.valid).toBe(true);
  await page.evaluate(() => window.__BB__?.placePlayer(20.5, 8.5, 'e'));
  await expect.poll(async () => (await grid(page))?.target).toEqual({ x: 21, y: 8 });
  expect((await grid(page))?.valid).toBe(false);
  await page.evaluate(() => window.__BB__?.setHeld(null));
  await expect.poll(async () => (await grid(page))?.visible).toBe(false);
});

for (const [name, held, x, y, facing, yaw] of [
  ['grid-benih-ladang', 'seed', 27.5, 8.5, 's', 0],
  ['grid-dekor-bukit', 'decor', 35.5, 8.5, 'w', -0.6],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([kind, px, py, f, cy]) => {
        await window.__BB__?.enterArea('sandbox');
        window.__BB__?.placePlayer(px, py, f);
        window.__BB__?.setCamera({ zoom: 1.4, yaw: cy });
        window.__BB__?.setHeld(kind);
      },
      [held, x, y, facing, yaw] as const,
    );
    await expect.poll(async () => (await grid(page))?.visible).toBe(true);
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
