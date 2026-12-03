import type { Page } from '@playwright/test';
import { FIELD_BED } from '../src/config/world';
import { manual, step } from './clock';
import { expect, test } from './fixtures';

async function view(page: Page, x: number, y: number, zoom: number) {
  await manual(page);
  await page.evaluate(
    async ([px, py, z]) => {
      await window.__BB__?.enterArea('sandbox');
      window.__BB__?.placePlayer(px, py, 's');
      window.__BB__?.setCamera({ yaw: 0, zoom: z });
    },
    [x, y, zoom] as const,
  );
  await step(page, 0.3);
}

test('ladang = bedengan bertepi tegas tepat di petak ladang (tidak meluber), sedikit lebih tinggi dari tanah', async ({
  game: { page },
}) => {
  await view(page, 27.5, 8, 0.7);
  const beds = await page.evaluate(() => window.__BB__?.beds() ?? null);
  expect(beds?.material).toBe('ground');
  expect(beds?.receiveShadow).toBe(true);
  expect(beds?.bounds).toMatchObject({ x0: 23, x1: 32, z0: 5, z1: 11 });
  const ground = (await page.evaluate(() => window.__BB__?.ground(27.5, 8))) ?? 0;
  expect(beds?.bounds?.top).toBeCloseTo(ground + FIELD_BED.raise + FIELD_BED.lift, 2);
  const terrain = await page.evaluate(() => window.__BB__?.terrain());
  expect(terrain?.meshes).toBe(2);
});

test('area tanpa ladang tidak punya bedengan', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('kos_a', 'pintu'));
  expect(await page.evaluate(() => window.__BB__?.beds() ?? null)).toBeNull();
});

for (const [name, x, y, zoom] of [
  ['ladang-tepi-utara', 28.5, 4.2, 0.5],
  ['ladang-utuh', 27.5, 8, 0.7],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await view(page, x, y, zoom);
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
