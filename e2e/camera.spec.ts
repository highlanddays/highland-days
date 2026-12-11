import type { Page } from '@playwright/test';
import { WORLD_CAMERA } from '../src/config/world';
import { hold, manual, step } from './clock';
import { expect, test } from './fixtures';

const camera = (page: Page) => page.evaluate(() => window.__BB__?.camera() ?? null);
const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

async function center(page: Page) {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('canvas tidak ada');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
}

test('Q/R memutar kamera, dan W tetap berarti menjauh dari layar', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  expect((await camera(page))?.yaw).toBe(0);
  await hold(page, ['KeyR'], 0.6);
  const yaw = (await camera(page))?.yaw ?? 0;
  expect(yaw).toBeGreaterThan(0.8);
  const a = await player(page);
  await hold(page, ['KeyW'], 0.5);
  const b = await player(page);
  const dx = (b?.x ?? 0) - (a?.x ?? 0);
  const dy = (b?.y ?? 0) - (a?.y ?? 0);
  expect(Math.hypot(dx, dy)).toBeGreaterThan(0.5);
  expect(Math.atan2(dx, dy)).toBeCloseTo(Math.atan2(-Math.sin(yaw), -Math.cos(yaw)), 1);
  await hold(page, ['KeyQ'], 1);
  expect((await camera(page))?.yaw).toBeLessThan(0);
});

test('scroll & tombol +/- mengatur zoom dalam batas', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  await center(page);
  await page.mouse.wheel(0, 100);
  await step(page, 0.1);
  expect((await camera(page))?.zoom).toBeGreaterThan(1);
  await page.evaluate(() => {
    const canvas = document.querySelector('#game canvas');
    for (let i = 0; i < 40; i++) {
      canvas?.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
      window.__BB__?.advance(1 / 60);
    }
  });
  expect((await camera(page))?.zoom).toBe(WORLD_CAMERA.minZoom);
  await hold(page, ['Minus'], 0.5);
  const out = (await camera(page))?.zoom ?? 0;
  expect(out).toBeGreaterThan(WORLD_CAMERA.minZoom * 1.15);
  await hold(page, ['Equal'], 0.3);
  expect((await camera(page))?.zoom).toBeLessThan(out);
});

test('seret klik kanan menggeser pandangan, lalu kamera kembali ke pemain saat berjalan', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  await center(page);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(300, 300, { steps: 5 });
  await page.mouse.up({ button: 'right' });
  await step(page, 0.1);
  const pan = async () => {
    const c = await camera(page);
    return Math.hypot(c?.pan.x ?? 9, c?.pan.y ?? 9);
  };
  expect(await pan()).toBeGreaterThan(0.5);
  await hold(page, ['KeyD'], 3);
  expect(await pan()).toBeLessThan(0.25);
});

test('kamera tertahan di batas peta & terkunci di dalam ruangan', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(1, 1, 's');
  });
  await step(page, 0.1);
  expect((await camera(page))?.focus).toEqual({ x: WORLD_CAMERA.edgeInset, y: WORLD_CAMERA.edgeInset });
  await page.evaluate(() => window.__BB__?.enterArea('kos_a'));
  await hold(page, ['KeyR'], 0.4);
  expect((await camera(page))?.yaw).toBe(0);
});

test('snapshot kamera di-zoom dekat', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('sandbox', 'depan_rumah'));
  await center(page);
  await manual(page);
  await page.mouse.wheel(0, -100);
  await step(page, 0.1);
  expect((await camera(page))?.zoom).toBeLessThan(1);
  await page.evaluate(async () => {
    window.__BB__?.setCamera({ zoom: 0.7 });
    window.__BB__?.placePlayer(9.5, 12, 's');
    await window.__BB__?.freeze(true);
  });
  await page.keyboard.press('Control');
  await expect(page.locator('.touch-controls')).toHaveCount(0);
  await expect(page).toHaveScreenshot('kamera-zoom-dekat.png');
});
