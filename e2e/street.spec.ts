import { countProps as count, expect, lembang, pulau, test } from './fixtures';

test('lampu PJU, tiang PLN berkabel & pagar rakitan sendiri tampil di Buahbatu dan Lembang (P1B-07a3c)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await expect.poll(() => count(page, 'street_lamp', 'buahbatu')).toBe(5);
  expect(await count(page, 'power_pole', 'buahbatu')).toBe(5);
  expect(await count(page, 'power_line', 'buahbatu')).toBe(4);
  expect(await count(page, 'fence', 'buahbatu')).toBe(16);
  const materials = (await page.evaluate(() => window.__BB__?.materials())) ?? [];
  for (const name of ['lamp:steel', 'metal:#a8acaf', 'pole:insulator']) expect(materials).toContain(name);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  await expect.poll(() => count(page, 'power_pole', 'lembang')).toBe(5);
  expect(await count(page, 'power_line', 'lembang')).toBe(4);
  expect(await count(page, 'stairs', 'lembang')).toBe(4);
  expect((await page.evaluate(() => window.__BB__?.models()))?.failed).toEqual([]);
});

test('prop jalan, pagar & tangga cukup ringan tanpa LOD (segitiga per prop)', async ({ game: { page } }) => {
  const tris = (model: 'street_lamp' | 'power_pole' | 'power_line' | 'fence' | 'stairs', props: Record<string, string | number> = {}) =>
    page.evaluate(([m, p]) => window.__BB__?.propTriangles(m, p) ?? Infinity, [model, props] as const);
  expect(await tris('street_lamp')).toBeLessThan(700);
  expect(await tris('power_pole')).toBeLessThan(900);
  expect(await tris('power_line', { length: 9 })).toBeLessThan(500);
  expect(await tris('fence', { length: 12, style: 'bamboo' })).toBeLessThan(3000);
  expect(await tris('fence', { length: 12, style: 'wood' })).toBeLessThan(2600);
  expect(await tris('fence', { length: 12, style: 'wall' })).toBeLessThan(800);
  expect(await tris('stairs', { w: 2, d: 3, dir: 'n', rise: 1.5 })).toBeLessThan(800);
});

test('model khas Bandung: warung bilik & rumah julang ngapak di Lembang, pos ronda di Buahbatu (P1B-07a5d)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  await expect.poll(() => count(page, 'warung', 'lembang')).toBe(1);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await expect.poll(() => count(page, 'pos_ronda', 'buahbatu')).toBe(1);
  const tris = (model: 'warung' | 'pos_ronda' | 'building', props: Record<string, string | number> = {}) =>
    page.evaluate(([m, p]) => window.__BB__?.propTriangles(m, p) ?? Infinity, [model, props] as const);
  expect(await tris('warung', { label: 'sign.warung' })).toBeLessThan(600);
  expect(await tris('pos_ronda')).toBeLessThan(700);
  expect(await tris('building', { w: 6, d: 5, roof: 'julang' })).toBeLessThan(1600);
});

test('titik baca Kebun Warga punya papan buletin fisik yang ringan (P1B-07b1, P1B-35c1)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  await expect.poll(() => count(page, 'bulletin_board', 'lembang')).toBe(1);
  const tris = await page.evaluate(() => window.__BB__?.propTriangles('bulletin_board', { label: 'sign.kebunWarga' }) ?? Infinity);
  expect(tris).toBeLessThan(1000);
});

test('papan nama tempat kayu & plang nama jalan hijau di tiang menggantikan papan datar (P1B-07b2, P1B-35c1)', async ({
  game: { page },
}) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await expect.poll(() => count(page, 'sign', 'buahbatu')).toBe(2);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  await expect.poll(() => count(page, 'sign', 'lembang')).toBe(3);
  const tris = (props: Record<string, string>) => page.evaluate((p) => window.__BB__?.propTriangles('sign', p) ?? Infinity, props);
  expect(await tris({ text: 'sign.kebunWarga' })).toBeLessThan(1000);
  expect(await tris({ text: 'sign.buahbatu', style: 'street' })).toBeLessThan(200);
});

test('papan toko beda gaya per jenis toko & tetap ringan (P1B-07b3)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  for (const signStyle of ['board', 'painted', 'hanging', 'neon', 'banner']) {
    const tris = await page.evaluate(
      (s) => window.__BB__?.propTriangles('building', { w: 5, d: 4, sign: 'sign.kopi', signStyle: s, awning: '#3b2a20' }) ?? Infinity,
      signStyle,
    );
    expect(tris).toBeLessThan(1600);
  }
  expect((await page.evaluate(() => window.__BB__?.models()))?.failed).toEqual([]);
});

test('perabot jalan memakai model 3D berlisensi, bukan rakitan kotak (P1B-35c1)', async ({ game: { page } }) => {
  await page.evaluate(
    async (at) => {
      await window.__BB__?.enterArea('bandung', 'lembang');
      window.__BB__?.placePlayer(at[0], at[1], 's');
    },
    lembang(13, 24),
  );
  const high = (await page.evaluate(() => window.__BB__?.trees().street)) ?? {};
  expect(high.fence).toBeGreaterThan(0);
  expect(high.sign).toBeGreaterThan(0);
  expect(high.notice).toBeGreaterThan(0);
  await page.evaluate(([x, y]) => window.__BB__?.placePlayer(x, y, 'n'), pulau(238, 227));
  const low = (await page.evaluate(() => window.__BB__?.trees().street)) ?? {};
  expect(low.bench).toBeGreaterThan(0);
});

for (const [name, x, y, yaw, zoom] of [
  ['perabot-jalan-kebun-lembang', ...lembang(11.5, 22), 0.2, 0.7],
  ['bangku-taman-buahbatu', ...pulau(238.5, 225.2), -0.4, 0.5],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, cy, cz]) => {
        const api = window.__BB__;
        await api?.enterArea('bandung');
        api?.setWorldTime(api.worldTimeAt(2, 10, 0));
        api?.placePlayer(px, py, 'n');
        api?.setCamera({ yaw: cy, zoom: cz });
        await api?.settle();
      },
      [x, y, yaw, zoom] as const,
    );
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });

test('jerami di Lembang memakai model 3D berlisensi (P1B-35c2b)', async ({ game: { page } }) => {
  await page.evaluate(
    async (at) => {
      await window.__BB__?.enterArea('bandung', 'lembang');
      window.__BB__?.placePlayer(at[0], at[1], 's');
      await window.__BB__?.settle();
    },
    lembang(36, 31),
  );
  await expect.poll(() => count(page, 'haystack', 'lembang')).toBe(5);
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.trees().street.haystack)) ?? 0).toBeGreaterThan(0);
  expect((await page.evaluate(() => window.__BB__?.models()))?.failed).toEqual([]);
});
