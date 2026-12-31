import type { Page } from '@playwright/test';
import { PLAYER } from '../src/config/balance';
import { hold, manual, step } from './clock';
import { buahbatu, expect, lembang, pulau, test } from './fixtures';
import { rockBlock } from '../src/world/props/rock-plan';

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
  const q = await walk(page, ['KeyS'], 5.9);
  expect(q?.y).toBeGreaterThan(22);
  expect(q?.anim).toBe('swim');
  await page.evaluate(() => window.__BB__?.placePlayer(26.4, 22, 'e'));
  const side = await walk(page, ['KeyD'], 5);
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
  const up = await walk(page, ['KeyA'], 8);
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

test('bangunan gabungan di antara kamera & pemain memudar lalu utuh lagi (P1B-11b1)', async ({ game: { page } }) => {
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung', 'depan_kos_a');
      window.__BB__?.placePlayer(x, y, 's');
      await window.__BB__?.settle();
    },
    pulau(196, 142.6),
  );
  await expect.poll(() => page.evaluate(() => window.__BB__?.occluding())).toContain('prop:building');
  await page.evaluate(([x, y]) => window.__BB__?.placePlayer(x, y, 'n'), pulau(196, 149.6));
  await expect.poll(() => page.evaluate(() => window.__BB__?.occluding())).toEqual([]);
});

test('dataran berlereng rumput bisa didaki tanpa tangga', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(6.5, 16.5, 's');
  });
  const p = await walk(page, ['KeyS'], 8);
  expect(p?.y).toBeGreaterThan(20.5);
});

test('pohon di antara kamera & pemain memudar supaya pemain tetap terlihat', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(14.5, 22.4, 's');
    await window.__BB__?.freeze(true);
  });
  expect(await page.evaluate(() => window.__BB__?.occluding())).toContain('prop:tree');
  await expect(page).toHaveScreenshot('collision-pohon-memudar.png');
  await page.evaluate(async () => {
    await window.__BB__?.freeze(false);
    window.__BB__?.placePlayer(20.5, 17.5, 's');
  });
  await expect.poll(() => page.evaluate(() => window.__BB__?.occluding())).toEqual([]);
});

test('tangga batu Lembang menapak: kaki tangga setinggi tanah bawah, puncaknya setinggi tanah atas (tidak melayang)', async ({
  game: { page },
}) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  const stairs = await page.evaluate(() => window.__BB__?.props('stairs') ?? []);
  expect(stairs).toHaveLength(4);
  const ups = new Map(
    (
      [
        [21.5, 4, -1, 0],
        [10.5, 4.5, 0, -1],
        [30, 8.5, 0, -1],
        [46.5, 4.5, 0, -1],
      ] as const
    ).map(([x, y, dx, dy]): [string, [number, number]] => [lembang(x, y).join(','), [dx, dy]]),
  );
  for (const s of stairs) {
    const [ux, uy] = ups.get(`${String(s.x)},${String(s.z)}`) ?? [0, 0];
    expect(ux + uy, `tangga ${String(s.x)},${String(s.z)}`).not.toBe(0);
    const [foot, top] = await page.evaluate(
      ([x, z, dx, dz]) => [
        window.__BB__?.ground(x - dx * 1.15, z - dz * 1.15) ?? 0,
        window.__BB__?.ground(x + dx * 1.15, z + dz * 1.15) ?? 0,
      ],
      [s.x, s.z, ux, uy] as const,
    );
    expect(Math.abs(s.y - foot), `kaki tangga ${String(s.x)},${String(s.z)}`).toBeLessThan(0.12);
    expect(Math.abs(s.y + 1 - top), `puncak tangga ${String(s.x)},${String(s.z)}`).toBeLessThan(0.2);
  }
});

test('undakan batu depan pintu & teras bisa dipijak: pemain naik ke atasnya, tidak tembus', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'depan_toko_bibit'));
  const [step, beside] = await page.evaluate(([a, b]) => [window.__BB__?.ground(a[0], a[1]) ?? 0, window.__BB__?.ground(b[0], b[1]) ?? 0], [
    lembang(9.5, 15.6),
    lembang(11.5, 16.2),
  ] as const);
  expect(step - beside).toBeGreaterThan(0.12);
  expect(step - beside).toBeLessThan(0.25);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  const [porch, yard] = await page.evaluate(([a, b]) => [window.__BB__?.ground(...a) ?? 0, window.__BB__?.ground(...b) ?? 0], [
    buahbatu(6, 30.2),
    buahbatu(6, 31.2),
  ] as const);
  expect(porch - yard).toBeGreaterThan(0.12);
});

test('semak bisa dilewati: pemain menembus semak & shader daunnya menyibak (P1B-29)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, y, 'e');
      await window.__BB__?.settle();
    },
    pulau(238, 169.6),
  );
  const p = await walk(page, ['KeyD'], 3);
  expect(p?.x).toBeGreaterThan(pulau(241, 0)[0]);
  const t = await page.evaluate(() => window.__BB__?.trees() ?? null);
  expect(t?.kinds.bush).toBeGreaterThan(0);
  expect(t?.programs).toContain('tree:true:true:brush|sceneFade');
});

test('batu besar padat: pemain berhenti di permukaan batu, badan tidak masuk ke dalamnya (P1B-43)', async ({ game: { page } }) => {
  const rock = rockBlock(...pulau(159, 105), 1.3);
  await manual(page);
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, y, 'n');
      await window.__BB__?.settle();
    },
    pulau(159, 108),
  );
  const p = await walk(page, ['KeyW'], 3);
  expect(p?.y).toBeGreaterThanOrEqual(rock.y + rock.h + PLAYER.radius - 0.01);
  expect(p?.y).toBeLessThan(rock.y + rock.h + PLAYER.radius + 0.1);
  await page.evaluate(async () => {
    window.__BB__?.setCamera({ zoom: 1.5, yaw: 0 });
    await window.__BB__?.freeze(true);
  });
  await expect(page).toHaveScreenshot('batu-besar-padat.png');
});
