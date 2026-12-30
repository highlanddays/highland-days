import type { Page } from '@playwright/test';
import { PLAYER } from '../src/config/balance';
import { manual, step } from './clock';
import { buahbatu, expect, pulau, test } from './fixtures';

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
  expect(walk).toBeCloseTo(PLAYER.walkSpeed, 1);
  expect(walk).toBeGreaterThan(1.3);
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

for (const [name, keys, camera] of [
  ['W+D', ['KeyW', 'KeyD'], 0.4],
  ['W+A sambil lari', ['ShiftLeft', 'KeyW', 'KeyA'], -0.6],
  ['W', ['KeyW'], 0.9],
] as const)
  test(`badan menghadap tepat ke arah jalan saat ${name} dengan kamera diputar (P1B-45)`, async ({ game: { page } }) => {
    await manual(page);
    await page.evaluate(
      async ([yaw, x, y]) => {
        await window.__BB__?.enterArea('bandung');
        window.__BB__?.placePlayer(x, y, 's');
        window.__BB__?.setCamera({ yaw });
        await window.__BB__?.settle();
      },
      [camera, ...pulau(153, 110)] as const,
    );
    for (const k of keys) await page.keyboard.down(k);
    await step(page, 0.4);
    const a = await player(page);
    await step(page, 0.8);
    const b = await player(page);
    const yaw = await page.evaluate(() => window.__BB__?.playerYaw() ?? 0);
    for (const k of keys) await page.keyboard.up(k);
    const travel = Math.atan2((b?.x ?? 0) - (a?.x ?? 0), (b?.y ?? 0) - (a?.y ?? 0));
    const off = Math.abs(Math.atan2(Math.sin(yaw - travel), Math.cos(yaw - travel)));
    expect(Math.hypot((b?.x ?? 0) - (a?.x ?? 0), (b?.y ?? 0) - (a?.y ?? 0))).toBeGreaterThan(0.5);
    expect(off).toBeLessThan(0.03);
  });

test('snapshot berjalan serong W+D: badan menghadap serong, bukan menyamping (P1B-45)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'tampilan cukup di desktop');
  await manual(page);
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, y, 's');
      window.__BB__?.setCamera({ yaw: 0.4, zoom: 0.8 });
      await window.__BB__?.settle();
    },
    pulau(153, 110),
  );
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyD');
  await step(page, 1.2);
  await page.evaluate(() => window.__BB__?.freeze(true, 0.3));
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyD');
  await expect(page).toHaveScreenshot('jalan-serong-wd.png');
});
