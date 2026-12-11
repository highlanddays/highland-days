import type { Page } from '@playwright/test';
import { PLAYER } from '../src/config/balance';
import { manual, step } from './clock';
import { buahbatu, expect, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

async function speed(page: Page, keys: string[]) {
  const sample = () => page.evaluate(() => ({ x: window.__BB__?.player()?.x ?? 0, t: window.__BB__?.clock() ?? 0 }));
  for (const k of keys) await page.keyboard.down(k);
  await step(page, 0.15);
  const a = await sample();
  await step(page, 0.5);
  const b = await sample();
  for (const k of keys) await page.keyboard.up(k);
  await step(page, 2 / 60);
  return (b.x - a.x) / (b.t - a.t);
}

async function press(page: Page, keys: string[], seconds: number) {
  for (const k of keys) await page.keyboard.down(k);
  await step(page, seconds);
  const during = await player(page);
  for (const k of keys) await page.keyboard.up(k);
  await step(page, 2 / 60);
  return during;
}

test('pemain muncul di spawn menghadap kamera, jalan & lari dengan keyboard', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  expect(await player(page)).toMatchObject({ area: 'sandbox', x: 20.5, y: 17.5, facing: 's', anim: 'idle' });

  expect(await press(page, ['KeyD'], 0.3)).toMatchObject({ facing: 'e', anim: 'walk' });
  expect(await player(page)).toMatchObject({ facing: 'e', anim: 'idle' });
  expect(await press(page, ['ShiftLeft', 'KeyA'], 0.3)).toMatchObject({ facing: 'w', anim: 'run' });
  const walk = await speed(page, ['KeyD']);
  const run = await speed(page, ['ShiftLeft', 'KeyA']);
  expect(walk).toBeCloseTo(PLAYER.walkSpeed, 0);
  expect(-run).toBeCloseTo(PLAYER.runSpeed, 0);

  await page.evaluate(() => window.__BB__?.placePlayer(20.5, 17.5, 's'));
  const diagonal = await press(page, ['KeyS', 'KeyA'], 0.3);
  expect(diagonal).toMatchObject({ facing: 'sw', anim: 'walk' });
  expect(await player(page)).toMatchObject({ facing: 'sw', anim: 'idle' });
});

test('pemain tertahan tepi ruangan', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('kos_a', 'pintu'));
  const p = await press(page, ['ShiftLeft', 'KeyD', 'KeyS'], 4);
  expect(p?.x).toBeCloseTo(7 - 0.35, 2);
  expect(p?.y).toBeCloseTo(6 - 0.35, 2);
  expect(p?.facing).toBe('se');
});

test('snapshot pemain menghadap barat setelah berjalan', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'depan_warung'));
  await page.evaluate(
    async ([x, y]) => {
      window.__BB__?.placePlayer(x, y, 'w');
      await window.__BB__?.freeze(true);
    },
    buahbatu(13, 11),
  );
  expect(await player(page)).toMatchObject({ facing: 'w', anim: 'idle' });
  await expect(page).toHaveScreenshot('player-west.png');
});
