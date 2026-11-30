import type { Page } from '@playwright/test';
import { PLAYER } from '../src/config/balance';
import { expect, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

async function speed(page: Page, keys: string[]) {
  const sample = () => page.evaluate(() => ({ x: window.__BB__?.player()?.x ?? 0, t: window.__BB__?.clock() ?? 0 }));
  const after = (t: number, span: number) =>
    page.waitForFunction(([from, s]) => (window.__BB__?.clock() ?? 0) - from >= s, [t, span] as const, { timeout: 20_000 });
  for (const k of keys) await page.keyboard.down(k);
  await after((await sample()).t, 0.15);
  const a = await sample();
  await after(a.t, 0.5);
  const b = await sample();
  for (const k of keys) await page.keyboard.up(k);
  return (b.x - a.x) / (b.t - a.t);
}

async function hold(page: Page, keys: string[], ms: number) {
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForFunction(() => window.__BB__?.player()?.anim !== 'idle', null, { timeout: 10_000 });
  await page.waitForTimeout(ms);
  const during = await player(page);
  await page.evaluate((codes) => {
    for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
  }, keys);
  for (const k of keys) await page.keyboard.up(k);
  await page.evaluate(
    () =>
      new Promise((done) => {
        requestAnimationFrame(() => requestAnimationFrame(done));
      }),
  );
  return during;
}

test('pemain muncul di spawn menghadap kamera, jalan & lari dengan keyboard', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  expect(await player(page)).toMatchObject({ area: 'sandbox', x: 20.5, y: 17.5, facing: 's', anim: 'idle' });

  expect(await hold(page, ['KeyD'], 300)).toMatchObject({ facing: 'e', anim: 'walk' });
  expect(await player(page)).toMatchObject({ facing: 'e', anim: 'idle' });
  expect(await hold(page, ['ShiftLeft', 'KeyA'], 300)).toMatchObject({ facing: 'w', anim: 'run' });
  const walk = await speed(page, ['KeyD']);
  const run = await speed(page, ['ShiftLeft', 'KeyA']);
  expect(walk).toBeCloseTo(PLAYER.walkSpeed, 0);
  expect(-run).toBeCloseTo(PLAYER.runSpeed, 0);

  await page.evaluate(() => window.__BB__?.placePlayer(20.5, 17.5, 's'));
  const diagonal = await hold(page, ['KeyS', 'KeyA'], 300);
  expect(diagonal).toMatchObject({ facing: 'sw', anim: 'walk' });
  expect(await player(page)).toMatchObject({ facing: 'sw', anim: 'idle' });
});

test('pemain tertahan tepi ruangan', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('kos_a', 'pintu'));
  const keys = ['ShiftLeft', 'KeyD', 'KeyS'];
  for (const k of keys) await page.keyboard.down(k);
  await expect
    .poll(
      async () => {
        const p = await player(page);
        return Math.abs((p?.x ?? 0) - (7 - 0.35)) < 0.005 && Math.abs((p?.y ?? 0) - (6 - 0.35)) < 0.005;
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  await page.waitForTimeout(500);
  const p = await player(page);
  for (const k of keys) await page.keyboard.up(k);
  expect(p?.x).toBeCloseTo(7 - 0.35, 2);
  expect(p?.y).toBeCloseTo(6 - 0.35, 2);
  expect(p?.facing).toBe('se');
});

test('snapshot pemain menghadap barat setelah berjalan', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('buahbatu', 'depan_warung'));
  await page.evaluate(() => {
    window.__BB__?.placePlayer(13, 11, 'w');
    window.__BB__?.freeze(true);
  });
  expect(await player(page)).toMatchObject({ facing: 'w', anim: 'idle' });
  await expect(page).toHaveScreenshot('player-west.png');
});
