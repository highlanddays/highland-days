import { RENDER_BUDGET } from '../src/config/graphics';
import { hold, manual } from './clock';
import { di, expect, pulau, test } from './fixtures';

const [OX, OZ] = di('dago', 0, 0);

const GANG = { z: OZ + 141.3, front: OZ + 145.85 - (4.2 + 1.3) / 2 } as const;

test('deretan kos di Dago: badan & tangga menghalangi, gang depan kos bisa dilalui (P1B-25b2b)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, y, 's');
      await window.__BB__?.settle();
    },
    pulau(207.6, 141.3),
  );
  const kinds = await page.evaluate(() => window.__BB__?.trees().kinds ?? {});
  expect(kinds.kos).toBeGreaterThan(0);
  await hold(page, ['KeyS'], 2);
  const p = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(p?.y).toBeLessThan(GANG.front);
  await page.evaluate(([x, y]) => window.__BB__?.placePlayer(x, y, 'e'), pulau(200, 141.3));
  await hold(page, ['KeyD'], 10);
  const q = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(q?.x).toBeGreaterThan(OX + 210);
  expect(Math.abs((q?.y ?? 0) - GANG.z)).toBeLessThan(1.2);
});

test('anggaran render di depan deretan kos tetap dalam batas HP (P1B-25b2b)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, y, 's');
      window.__BB__?.setCamera({ yaw: Math.PI, zoom: 1.6 });
      await window.__BB__?.settle();
    },
    pulau(220, 140),
  );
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
        await api?.settle();
      },
      [...di('dago', x, y), hour, yaw, zoom] as const,
    );
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });

const RUMAH = { x: OX + 251, gang: OZ + 141.3, front: OZ + 146.4, fence: OZ + 143 } as const;

test('rumah dijadikan kos: masuk lewat gerbang ke halaman, badan rumah menghalangi (P1B-32b)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(
    async ([x, z]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, z, 's');
      await window.__BB__?.settle();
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
      await window.__BB__?.settle();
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
        await api?.settle();
      },
      [...di('dago', x, y), hour, yaw, zoom] as const,
    );
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });

const MINIMALIS = { gate: OX + 267.58, gang: OZ + 141.3, front: OZ + 148.4, fence: OZ + 143 } as const;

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
      [...di('dago', x, y), hour, yaw, zoom] as const,
    );
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });

const GANG_KOS = {
  gate: OX + 215.25,
  gang: OZ + 141.3,
  fence: OZ + 143,
  court: { from: OZ + 151.4, to: OZ + 153.6 },
  x: OX + 218.6,
} as const;

test('kos bergang: masuk lewat lorong samping sampai pelataran, deret kamar menghalangi (P1B-32d)', async ({ game: { page } }) => {
  await page.evaluate(
    async ([x, z]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, z, 's');
      await window.__BB__?.settle();
    },
    [GANG_KOS.gate, GANG_KOS.gang] as const,
  );
  await manual(page);
  const kinds = await page.evaluate(() => window.__BB__?.trees().kinds ?? {});
  expect(kinds.kos_gang).toBeGreaterThan(0);
  await hold(page, ['KeyS'], 10);
  const p = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(p?.y).toBeGreaterThan(GANG_KOS.court.from);
  expect(p?.y).toBeLessThan(GANG_KOS.court.to);
});

test('kos bergang: gang beratap fiber bisa disusuri, atap tembus pandang tidak memudarkan bangunan (P1B-32d)', async ({
  game: { page },
}) => {
  await page.evaluate(
    async ([x, z]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, z, 's');
      window.__BB__?.setCamera({ yaw: Math.PI, zoom: 2.2 });
      await window.__BB__?.settle();
    },
    [GANG_KOS.x, (GANG_KOS.court.from + GANG_KOS.court.to) / 2] as const,
  );
  await manual(page);
  await hold(page, ['KeyW'], 4);
  const p = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(p?.y).toBeGreaterThan(GANG_KOS.court.to + 2);
  expect(Math.abs((p?.x ?? 0) - GANG_KOS.x)).toBeLessThan(0.5);
  await expect.poll(() => page.evaluate(() => window.__BB__?.occluding() ?? [])).not.toContain('prop:kos_gang');
});

test('anggaran render di depan & di dalam kos bergang tetap dalam batas HP (P1B-32d)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  for (const [x, z, yaw, zoom] of [
    [OX + 216.5, OZ + 141.6, Math.PI - 0.5, 2.2],
    [GANG_KOS.x, OZ + 157.5, Math.PI, 2.2],
  ] as const) {
    await page.evaluate(
      async ([px, pz, cy, cz]) => {
        await window.__BB__?.enterArea('bandung');
        window.__BB__?.placePlayer(px, pz, 's');
        window.__BB__?.setCamera({ yaw: cy, zoom: cz });
        await window.__BB__?.settle();
      },
      [x, z, yaw, zoom] as const,
    );
    await page.waitForTimeout(500);
    const stats = await page.evaluate(() => window.__BB__?.renderStats());
    expect(stats?.calls).toBeLessThanOrEqual(RENDER_BUDGET.calls);
    expect(stats?.triangles).toBeLessThanOrEqual(RENDER_BUDGET.triangles);
  }
});

const GANG_VIEWS = [
  ['kos-gang-depan', OX + 216.5, OZ + 141.6, 10, Math.PI - 0.5, 2.2],
  ['kos-gang-lorong', OX + 215.3, OZ + 147, 10, Math.PI, 2.6],
  ['kos-gang', GANG_KOS.x, OZ + 157.5, 10, Math.PI, 2.2],
  ['kos-gang-malam', GANG_KOS.x, OZ + 157.5, 20, Math.PI, 2.2],
] as const;

const DAGO_FOLLOW = [
  ['kos-dago-ikuti', OX + 222, OZ + 140.2, 10, Math.PI, 1.6],
  ['kos-gang-ikuti', GANG_KOS.x, OZ + 156, 10, Math.PI, 1.6],
] as const;

function snapshot(name: string, x: number, y: number, hour: number, yaw: number, zoom: number): void {
  test(`snapshot ${name} (P1B-32d)`, async ({ game: { page } }) => {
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
}

for (const [name, x, y, hour, yaw, zoom] of GANG_VIEWS) snapshot(name, x, y, hour, yaw, zoom);

test.describe('kamera Ikuti arah (P1B-32d)', () => {
  test.use({ camera: 'follow' });
  for (const [name, x, y, hour, yaw, zoom] of DAGO_FOLLOW) snapshot(name, x, y, hour, yaw, zoom);
});

test('tandon air di atap kos memakai model toren plastik 3D (P1B-35c2b)', async ({ game: { page } }) => {
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, y, 's');
      await window.__BB__?.settle();
    },
    pulau(220, 140),
  );
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.trees().tanks.total)) ?? 0).toBeGreaterThan(0);
  const tanks = await page.evaluate(() => window.__BB__?.trees().tanks);
  expect(tanks?.models).toBe(tanks?.total);
});
