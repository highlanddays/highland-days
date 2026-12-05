import type { Page } from '@playwright/test';
import { PLAYER } from '../src/config/balance';
import { hold, manual, step } from './clock';
import { expect, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

async function walk(page: Page, keys: string[], seconds: number) {
  await hold(page, keys, seconds);
  return player(page);
}

test('pemain tidak menembus rumah, berhenti tepat di depan dinding', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('sandbox', 'depan_rumah'));
  const p = await walk(page, ['KeyW'], 2.5);
  expect(p?.y).toBeLessThan(10.2);
  expect(p?.y).toBeGreaterThanOrEqual(9.4 + PLAYER.radius - 0.01);
});

test('pemain bisa masuk sampai ke tengah kolam yang dalam (berenang), tanpa batas sisi (P1B-06c)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(31, 16.5, 's');
  });
  const q = await walk(page, ['KeyS'], 4);
  expect(q?.y).toBeGreaterThan(22);
  expect(q?.anim).toBe('swim');
  await page.evaluate(() => window.__BB__?.placePlayer(26.4, 22, 'e'));
  const side = await walk(page, ['KeyD'], 2.5);
  expect(side?.x).toBeGreaterThan(29.5);
});

test('tebing menghalangi, tangga batu membawa pemain naik ke dataran tinggi', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(14.5, 25, 'w');
  });
  const blocked = await walk(page, ['KeyA'], 1.2);
  expect(blocked?.x).toBeGreaterThan(12);
  await page.evaluate(() => window.__BB__?.placePlayer(16, 21, 'w'));
  const up = await walk(page, ['KeyA'], 4);
  expect(up?.x).toBeLessThan(11.5);
});

async function jumping(page: Page, key: string, jumps: number) {
  await page.keyboard.down(key);
  for (let i = 0; i < jumps; i++) {
    await page.keyboard.press('Space');
    await step(page, 0.4);
  }
  await page.keyboard.up(key);
  return player(page);
}

test('undakan batu rendah hanya bisa dinaiki sambil melompat', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(3.2, 11, 'n');
  });
  const stopped = await walk(page, ['KeyW'], 1.5);
  expect(stopped?.y).toBeGreaterThan(9.5);
  const top = await jumping(page, 'KeyW', 8);
  expect(top?.y).toBeLessThan(8.5);
});

test('tebing batu 1 m tetap menghalangi walau melompat', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(14.5, 25, 'w');
  });
  const p = await jumping(page, 'KeyA', 6);
  expect(p?.x).toBeGreaterThan(12);
});

test('dataran berlereng rumput bisa didaki tanpa tangga', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(6.5, 16.5, 's');
  });
  const p = await walk(page, ['KeyS'], 4);
  expect(p?.y).toBeGreaterThan(20.5);
});

test('pohon di antara kamera & pemain memudar supaya pemain tetap terlihat', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(14.5, 22.4, 's');
    window.__BB__?.freeze(true);
  });
  expect(await page.evaluate(() => window.__BB__?.occluding())).toContain('prop:tree');
  await expect(page).toHaveScreenshot('collision-pohon-memudar.png');
  await page.evaluate(() => {
    window.__BB__?.freeze(false);
    window.__BB__?.placePlayer(20.5, 17.5, 's');
  });
  await expect.poll(() => page.evaluate(() => window.__BB__?.occluding())).toEqual([]);
});
