import type { Page } from '@playwright/test';
import { manual, step, until } from './clock';
import { expect, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

test('tombol Spasi membuat pemain melompat lalu mendarat, bisa sambil berjalan', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  const start = await player(page);
  await page.keyboard.down('KeyD');
  await step(page, 0.1);
  await page.keyboard.press('Space');
  await step(page, 1 / 60);
  const air = await player(page);
  expect(air?.anim).toBe('jump');
  expect(air?.air).toBeGreaterThanOrEqual(0);
  await step(page, 0.2);
  expect((await player(page))?.air).toBeGreaterThan(0);
  expect(await until(page, async () => (await player(page))?.anim === 'walk', 2)).toBe(true);
  await page.keyboard.up('KeyD');
  const landed = await player(page);
  expect(landed?.air).toBeUndefined();
  expect(landed?.x).toBeGreaterThan(start?.x ?? 0);
});

test('lompat tidak membuat pemain menembus rumah', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('sandbox', 'depan_rumah'));
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Space');
    await step(page, 0.6);
  }
  await page.keyboard.up('KeyW');
  expect((await player(page))?.y).toBeGreaterThan(9.4);
});
