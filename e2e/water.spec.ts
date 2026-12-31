import type { Page } from '@playwright/test';
import { manual, step, until } from './clock';
import { PLAYER } from '../src/config/balance';
import { SWIM } from '../src/config/world';
import { buahbatu, expect, lembang, spot, test } from './fixtures';

const water = (page: Page) => page.evaluate(() => window.__BB__?.water() ?? null);
const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

test('nyebur ke air dangkal: cipratan, basah, masih ngarung (belum berenang), menetes setelah naik', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(31, 16.5, 's');
  });
  const before = (await water(page))?.splashes ?? 0;
  expect(await water(page)).toMatchObject({ inWater: false, wetness: 0 });

  await page.keyboard.down('KeyS');
  expect(await until(page, async () => (await water(page))?.inWater === true, 3)).toBe(true);
  expect((await water(page))?.splashes).toBe(before + 1);
  await step(page, 0.4);
  await page.keyboard.up('KeyS');
  const wading = await player(page);
  expect(wading?.y).toBeGreaterThan(18.8);
  expect(wading?.y).toBeLessThan(20);
  expect(wading?.anim).not.toBe('swim');
  expect((await water(page))?.swimming).toBe(false);
  await step(page, 1.2);
  expect((await water(page))?.wetness).toBe(1);

  await page.keyboard.down('KeyW');
  expect(await until(page, async () => (await water(page))?.inWater === false, 3)).toBe(true);
  await step(page, 0.4);
  await page.keyboard.up('KeyW');
  expect(await until(page, async () => ((await water(page))?.particles ?? 0) > 0, 2)).toBe(true);
  const dripping = await water(page);
  expect(dripping?.wetness).toBeLessThan(1);
  expect(dripping?.wetness).toBeGreaterThan(0);
});

const drops = (page: Page) => page.evaluate(() => window.__BB__?.drops() ?? null);

async function splash(page: Page) {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(31, 16.5, 's');
    window.__BB__?.setCamera({ yaw: 0, zoom: 0.55 });
  });
  await page.keyboard.down('KeyS');
  expect(await until(page, async () => (await water(page))?.inWater === true, 3)).toBe(true);
  await page.keyboard.up('KeyS');
}

test('cipratan berupa tetes bulat lembut beragam ukuran yang mengecil lalu hilang (bukan kotak)', async ({ game: { page } }) => {
  await splash(page);
  const fresh = await drops(page);
  expect(fresh?.shape).toBe('IcosahedronGeometry');
  expect(fresh?.triangles).toBeGreaterThanOrEqual(80);
  expect(fresh?.opacity).toBeLessThan(1);
  const sizes = fresh?.scales ?? [];
  expect(sizes.length).toBeGreaterThan(10);
  expect(Math.max(...sizes) - Math.min(...sizes)).toBeGreaterThan(0.2);
  expect(Math.min(...sizes)).toBeGreaterThan(0.6);
  await step(page, 0.4);
  const later = (await drops(page))?.scales ?? [];
  expect(later.length).toBeGreaterThan(0);
  expect(Math.max(...later)).toBeLessThan(Math.max(...sizes));
  expect(await until(page, async () => ((await drops(page))?.scales.length ?? 1) === 0, 3)).toBe(true);
});

test('snapshot cipratan bulat', async ({ game: { page } }) => {
  await splash(page);
  await step(page, 0.3);
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('cipratan-bulat.png', { timeout: 60_000 });
});

async function swimTo(page: Page, seconds: number, key: 'KeyS' | 'KeyD' = 'KeyS') {
  await manual(page);
  await page.evaluate(async (east) => {
    await window.__BB__?.enterArea('sandbox');
    if (east) window.__BB__?.placePlayer(25.6, 22.4, 'e');
    else window.__BB__?.placePlayer(31, 16.5, 's');
    window.__BB__?.setCamera({ yaw: 0, zoom: 0.8 });
  }, key === 'KeyD');
  await page.keyboard.down(key);
  await step(page, seconds);
}

test('berenang di air dalam: badan miring & kepala di atas air, diam → mengapung, tak bisa lompat, naik ke darat → jalan lagi (P1B-06c)', async ({
  game: { page },
}) => {
  await swimTo(page, 6);
  const swim = await water(page);
  const p = await player(page);
  expect(p?.anim).toBe('swim');
  expect(swim?.swimming).toBe(true);
  expect(swim?.pitch).toBeGreaterThan(0.9);
  expect(swim?.body).toBeCloseTo((swim?.surface ?? 0) - SWIM.lie - SWIM.hip, 1);
  expect(swim?.ripples).toBeGreaterThan(0);

  await page.keyboard.up('KeyS');
  await step(page, 1);
  const tread = await water(page);
  expect((await player(page))?.anim).toBe('tread');
  expect(tread?.pitch).toBeLessThan(0.05);
  expect(tread?.body).toBeLessThan((tread?.surface ?? 0) - 0.4);
  await page.keyboard.press('Space');
  await step(page, 0.2);
  expect((await player(page))?.air).toBeUndefined();

  await page.keyboard.down('KeyW');
  expect(await until(page, async () => (await water(page))?.inWater === false, 6)).toBe(true);
  await page.keyboard.up('KeyW');
  expect((await player(page))?.anim).toBe('walk');
  expect((await water(page))?.swimming).toBe(false);
});

for (const [name, still] of [
  ['renang-kolam', false],
  ['mengapung-kolam', true],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    const key = still ? 'KeyS' : 'KeyD';
    await swimTo(page, 5.4, key);
    if (still) {
      await page.keyboard.up(key);
      await step(page, 1.2);
    } else expect((await player(page))?.anim).toBe('swim');
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`, { timeout: 60_000 });
    if (!still) await page.keyboard.up(key);
  });

test('berjalan di air lebih lambat daripada di darat', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(28.5, 19.5, 'e');
  });
  await page.keyboard.down('KeyD');
  await step(page, 0.15);
  const sample = () => page.evaluate(() => ({ x: window.__BB__?.player()?.x ?? 0, t: window.__BB__?.clock() ?? 0 }));
  const a = await sample();
  await step(page, 0.5);
  const b = await sample();
  await page.keyboard.up('KeyD');
  const speed = (b.x - a.x) / (b.t - a.t);
  expect(Math.abs(speed / (PLAYER.walkSpeed * PLAYER.wadeFactor) - 1)).toBeLessThan(0.08);
  expect(speed).toBeLessThan(PLAYER.walkSpeed);
});

test('snapshot pemain terendam & basah di air dangkal', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(30.5, 19.5, 's');
  });
  await step(page, 0.1);
  expect((await water(page))?.inWater).toBe(true);
  await step(page, 2.5);
  const calm = async () => {
    const w = await water(page);
    return w?.particles === 0 && w.ripples === 0;
  };
  expect(await until(page, calm, 10, 0.2)).toBe(true);
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('air-terendam-basah.png');
});

const surface = (page: Page, x?: number, z?: number) =>
  page.evaluate(([px, pz]) => window.__BB__?.waterSurface(px, pz) ?? null, [x, z] as const);

test('air sungai mengalir searah arus (hulu → hilir), kolam taman tetap tenang', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  const river = await surface(page, ...lembang(25.5, 15.5));
  expect(river).toMatchObject({ material: 'water', normalMap: true });
  expect(river?.roughness).toBeLessThan(0.3);
  expect(river?.flowing).toBeGreaterThan(0);
  expect(river?.flow.z).toBeGreaterThan(0.5);
  expect(Math.abs(river?.flow.x ?? 1)).toBeLessThan(0.2);
  expect((await surface(page, ...lembang(14.5, 2)))?.flow.z).toBeGreaterThan(0.5);
  expect((await surface(page, ...lembang(0.5, 8.5)))?.flow.x).toBeLessThan(-0.3);
  const t0 = river?.time ?? 0;
  await expect.poll(async () => ((await surface(page))?.time ?? 0) - t0, { timeout: 30_000 }).toBeGreaterThan(0.5);

  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  const pond = await surface(page, ...buahbatu(40, 30.5));
  expect(pond).toMatchObject({ material: 'water', normalMap: true, flow: { x: 0, z: 0 } });
  expect(pond?.vertices).toBeGreaterThan(0);
});

for (const [name, area, x, y, zoom, hidden] of [
  ['air-sungai-mengalir', 'lembang', 25.5, 18, 1.2, ['prop:bamboo']],
  ['air-kolam-tenang', 'buahbatu', 39, 28, 1.4, []],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    const p = spot(area, x, y);
    await page.evaluate(
      async ([a, s, px, py, cz]) => {
        await window.__BB__?.enterArea(a, s);
        window.__BB__?.placePlayer(px, py, 'n');
        window.__BB__?.setCamera({ yaw: 0, zoom: cz });
        await window.__BB__?.freeze(true);
      },
      [p.area, p.spawn, p.x, p.y, zoom] as const,
    );
    expect(await page.evaluate(() => window.__BB__?.occluding())).toEqual(expect.arrayContaining([...hidden]));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
