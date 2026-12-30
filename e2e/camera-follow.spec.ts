import type { Page } from '@playwright/test';
import { hold, manual, step } from './clock';
import { expect, pulau, test } from './fixtures';

test.use({ camera: 'follow' });

const camera = (page: Page) => page.evaluate(() => window.__BB__?.camera() ?? null);
const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);
const gap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

async function start(page: Page, x: number, y: number) {
  await manual(page);
  await page.evaluate(
    async ([px, py]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(px, py, 'n');
      window.__BB__?.setCamera({ yaw: 0 });
      await window.__BB__?.settle();
    },
    pulau(x, y),
  );
}

test('berjalan ke samping: kamera berputar ke belakang karakter & langkah tetap lurus (P1B-31a)', async ({ game: { page } }) => {
  await start(page, 160, 176);
  const a = await player(page);
  await hold(page, ['KeyD'], 6);
  const b = await player(page);
  const dx = (b?.x ?? 0) - (a?.x ?? 0);
  const dy = (b?.y ?? 0) - (a?.y ?? 0);
  expect(dx).toBeGreaterThan(4);
  expect(Math.abs(dy)).toBeLessThan(dx * 0.15);
  expect(gap((await camera(page))?.yaw ?? 0, -Math.PI / 2)).toBeLessThan(0.25);
  await hold(page, ['KeyW'], 2);
  const c = await player(page);
  expect((c?.x ?? 0) - (b?.x ?? 0)).toBeGreaterThan(1);
});

test('mode Kamera: Tetap tidak ikut berputar (P1B-31a)', async ({ game: { page } }) => {
  await page.locator('.settings-button').click();
  await page.locator('[data-setting="camera"][data-value="fixed"]').click();
  await expect(page.locator('[data-setting="camera"][data-value="fixed"]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('.settings-panel')).toHaveCount(0);
  await start(page, 160, 176);
  await hold(page, ['KeyD'], 3);
  expect((await camera(page))?.yaw).toBe(0);
});

test('berjalan menuju kos Dago: kamera berbalik sehingga kos terlihat dari depan (P1B-31a)', async ({ game: { page } }) => {
  await start(page, 219, 133);
  await hold(page, ['KeyS'], 9.2);
  expect(gap((await camera(page))?.yaw ?? 0, Math.PI)).toBeLessThan(0.5);
  await page.evaluate(() => {
    const api = window.__BB__;
    api?.setWorldTime(api.worldTimeAt(2, 10, 0));
  });
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('kamera-ikut-ke-kos.png');
});

test('berlari menuruni jalan raya Lembang: kamera turun halus, tidak memantul & tidak masuk tanah (P1B-49)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    const api = window.__BB__;
    await api?.enterArea('bandung');
    api?.placePlayer(1124, 640, 's');
    api?.setCamera({ yaw: Math.PI });
    await api?.settle();
  });
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await step(page, 1);
  const track = await page.evaluate(() => {
    const api = window.__BB__;
    if (!api) return [];
    return Array.from({ length: 150 }, () => {
      api.advance(1 / 30);
      const { eye } = api.camera();
      return { eye: eye.y, under: api.ground(eye.x, eye.z) ?? 0, z: api.player()?.y ?? 0 };
    });
  });
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  const speeds = track.slice(1).map((p, i) => (p.eye - (track[i]?.eye ?? p.eye)) * 30);
  const jolts = speeds.slice(1).map((v, i) => Math.abs(v - (speeds[i] ?? v)));
  expect((track.at(-1)?.z ?? 0) - (track[0]?.z ?? 0)).toBeGreaterThan(12);
  expect((track[0]?.eye ?? 0) - (track.at(-1)?.eye ?? 0)).toBeGreaterThan(1.5);
  for (const p of track) expect(p.eye - p.under).toBeGreaterThan(0.45);
  expect(Math.max(...jolts)).toBeLessThan(0.6);
});
