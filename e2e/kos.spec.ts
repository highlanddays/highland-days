import { RENDER_BUDGET } from '../src/config/graphics';
import { hold, manual } from './clock';
import { expect, test } from './fixtures';

const GANG = { z: 141.3, front: 145.85 - (4.2 + 1.3) / 2 } as const;

test('deretan kos di Dago: badan & tangga menghalangi, gang depan kos bisa dilalui (P1B-25b2b)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('bandung');
    window.__BB__?.placePlayer(221, 141.3, 's');
  });
  const kinds = await page.evaluate(() => window.__BB__?.trees().kinds ?? {});
  expect(kinds.kos).toBeGreaterThan(0);
  await hold(page, ['KeyS'], 2);
  const p = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(p?.y).toBeLessThan(GANG.front);
  await page.evaluate(() => window.__BB__?.placePlayer(200, 141.3, 'e'));
  await hold(page, ['KeyD'], 5);
  const q = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(q?.x).toBeGreaterThan(210);
  expect(Math.abs((q?.y ?? 0) - GANG.z)).toBeLessThan(1.2);
});

test('anggaran render di depan deretan kos tetap dalam batas HP (P1B-25b2b)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('bandung');
    window.__BB__?.placePlayer(220, 140, 's');
    window.__BB__?.setCamera({ yaw: Math.PI, zoom: 1.6 });
  });
  await page.waitForTimeout(500);
  const stats = await page.evaluate(() => window.__BB__?.renderStats());
  expect(stats?.calls).toBeLessThanOrEqual(RENDER_BUDGET.calls);
  expect(stats?.triangles).toBeLessThanOrEqual(RENDER_BUDGET.triangles);
});

for (const [name, x, y, hour, yaw, zoom] of [
  ['kos-deret', 214, 141.2, 10, 2.75, 1.7],
  ['kos-tangga-sore', 231, 141, 17, -2.7, 1.3],
  ['kos-malam', 218, 141.5, 20, 2.9, 1],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, h, cy, cz]) => {
        const api = window.__BB__;
        await api?.enterArea('bandung');
        api?.setWorldTime(api.worldTimeAt(2, h, 0));
        api?.placePlayer(px, py, 's');
        api?.setCamera({ yaw: cy, zoom: cz });
      },
      [x, y, hour, yaw, zoom] as const,
    );
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });

const RUMAH = { x: 251, gang: 141.3, front: 146.4, fence: 143 } as const;

test('rumah dijadikan kos: masuk lewat gerbang ke halaman, badan rumah menghalangi (P1B-32b)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(
    async ([x, z]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, z, 's');
    },
    [RUMAH.x, RUMAH.gang] as const,
  );
  const kinds = await page.evaluate(() => window.__BB__?.trees().kinds ?? {});
  expect(kinds.kos_rumah).toBeGreaterThan(0);
  await hold(page, ['KeyS'], 2.5);
  const p = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(p?.y).toBeGreaterThan(RUMAH.fence);
  expect(p?.y).toBeLessThan(RUMAH.front);
});

test('anggaran render di depan rumah dijadikan kos tetap dalam batas HP (P1B-32b)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  await page.evaluate(
    async ([x, z]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, z, 's');
      window.__BB__?.setCamera({ yaw: Math.PI - 0.5, zoom: 2 });
    },
    [RUMAH.x, RUMAH.gang] as const,
  );
  await page.waitForTimeout(500);
  const stats = await page.evaluate(() => window.__BB__?.renderStats());
  expect(stats?.calls).toBeLessThanOrEqual(RENDER_BUDGET.calls);
  expect(stats?.triangles).toBeLessThanOrEqual(RENDER_BUDGET.triangles);
});

for (const [name, x, y, hour, yaw, zoom] of [
  ['kos-rumah', 251, 144.5, 10, Math.PI - 0.5, 2],
  ['kos-rumah-samping', 257.5, 149, 10, 1.4, 1.6],
  ['kos-rumah-malam', 251, 144.5, 20, Math.PI, 2],
] as const)
  test(`snapshot ${name} (P1B-32b)`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, h, cy, cz]) => {
        const api = window.__BB__;
        await api?.enterArea('bandung');
        api?.setWorldTime(api.worldTimeAt(2, h, 0));
        api?.placePlayer(px, py, 's');
        api?.setCamera({ yaw: cy, zoom: cz });
      },
      [x, y, hour, yaw, zoom] as const,
    );
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });

const MINIMALIS = { gate: 267.58, gang: 141.3, front: 148.4, fence: 143 } as const;

test('kos minimalis: masuk lewat gerbang geser ke halaman berpaving, gedung menghalangi (P1B-32c)', async ({ game: { page } }) => {
  await page.evaluate(
    async ([x, z]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, z, 's');
      await window.__BB__?.settle();
    },
    [MINIMALIS.gate, MINIMALIS.gang] as const,
  );
  await manual(page);
  const kinds = await page.evaluate(() => window.__BB__?.trees().kinds ?? {});
  expect(kinds.kos_minimalis).toBeGreaterThan(0);
  await hold(page, ['KeyS'], 3);
  const p = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(p?.y).toBeGreaterThan(MINIMALIS.fence);
  expect(p?.y).toBeLessThan(MINIMALIS.front);
});

test('anggaran render di depan kos minimalis tetap dalam batas HP (P1B-32c)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  await page.evaluate(
    async ([x, z]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, z, 's');
      window.__BB__?.setCamera({ yaw: Math.PI + 0.45, zoom: 2.6 });
      await window.__BB__?.settle();
    },
    [MINIMALIS.gate, MINIMALIS.gang] as const,
  );
  await page.waitForTimeout(500);
  const stats = await page.evaluate(() => window.__BB__?.renderStats());
  expect(stats?.calls).toBeLessThanOrEqual(RENDER_BUDGET.calls);
  expect(stats?.triangles).toBeLessThanOrEqual(RENDER_BUDGET.triangles);
});

for (const [name, x, y, hour, yaw, zoom] of [
  ['kos-minimalis', 268.3, 144.5, 10, Math.PI + 0.45, 2.6],
  ['kos-minimalis-parkir', 270.5, 138.5, 10, Math.PI, 3],
  ['kos-minimalis-malam', 268.3, 144.5, 20, Math.PI, 2.6],
] as const)
  test(`snapshot ${name} (P1B-32c)`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, h, cy, cz]) => {
        const api = window.__BB__;
        await api?.enterArea('bandung');
        api?.setWorldTime(api.worldTimeAt(2, h, 0));
        api?.placePlayer(px, py, 's');
        api?.setCamera({ yaw: cy, zoom: cz });
        await api?.settle();
      },
      [x, y, hour, yaw, zoom] as const,
    );
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
