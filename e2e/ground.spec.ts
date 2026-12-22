import type { PropModel } from '../src/config/world';
import { expect, test } from './fixtures';

test('tanah memakai material PBR baru dengan semua lapisan tekstur (UV dunia, perpaduan halus)', async ({ game: { page } }) => {
  for (const area of ['bandung', 'rumah_pemain'] as const) {
    await page.evaluate((a) => window.__BB__?.enterArea(a, a === 'bandung' ? 'lembang' : undefined), area);
    expect(await page.evaluate(() => window.__BB__?.terrain())).toMatchObject({ material: 'ground', layers: 14 });
  }
});

test('tekstur tanah berformat KTX2 dimuat dari cache unduhan berversi (?v=<hash file>), tanpa diminta ulang (P1B-14)', async ({
  game: { page },
}) => {
  const urls: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/textures/ground/')) urls.push(r.url());
  });
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  const cached = await page.evaluate(async () =>
    (await (await caches.open('bb-aset')).keys()).map((r) => r.url).filter((u) => u.includes('/textures/ground/')),
  );
  expect(cached.length).toBeGreaterThanOrEqual(3);
  for (const u of cached) expect(u).toMatch(/\.ktx2\?v=[0-9a-f]{10}$/);
  expect(urls).toEqual([]);
});

test('bangunan, jalan & pinggiran peta memakai material permukaan PBR (normal & roughness map)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  const info = await page.evaluate(() => window.__BB__?.surfaces());
  expect(info?.ready).toBe(true);
  expect(info?.pbr).toBeGreaterThan(5);
});

test('rumah memakai kaca reflektif, pintu berpanel bergagang & bubungan bulat dengan segitiga terbatas (P1B-07a5b)', async ({
  game: { page },
}) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  const materials = (await page.evaluate(() => window.__BB__?.materials())) ?? [];
  for (const name of ['glass', 'metal:#c9a54a']) expect(materials).toContain(name);
  const tris = (props: Record<string, string | number>) =>
    page.evaluate((p) => window.__BB__?.propTriangles('building', p) ?? Infinity, props);
  expect(await tris({ w: 6, d: 5, roof: 'hip' })).toBeLessThan(1500);
  expect(await tris({ w: 6, d: 5, roof: 'gable' })).toBeLessThan(1400);
});

test('interior memakai lantai foto & permukaan PBR (P1B-07a5c)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('rumah_pemain'));
  const materials = (await page.evaluate(() => window.__BB__?.materials())) ?? [];
  expect(materials).toContain('ground');
  const info = await page.evaluate(() => window.__BB__?.surfaces());
  expect(info?.pbr).toBeGreaterThan(10);
});

test('perabot ruang tamu & makan memakai model 3D berlisensi yang tetap ringan (P1B-35c3a)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('rumah_pemain'));
  expect((await page.evaluate(() => window.__BB__?.models()))?.failed).toEqual([]);
  const tris = (model: PropModel) => page.evaluate((m) => window.__BB__?.propTriangles(m) ?? 0, model);
  for (const [model, low, high] of [
    ['sofa', 1500, 2600],
    ['tv', 1000, 1700],
    ['coffee_table', 800, 1600],
    ['dining_table', 2500, 3500],
    ['chair', 300, 700],
    ['rug', 2, 50],
  ] as const) {
    const n = await tris(model);
    expect(n, model).toBeGreaterThanOrEqual(low);
    expect(n, model).toBeLessThanOrEqual(high);
  }
});

test('perabot kamar memakai model 3D berlisensi yang tetap ringan (P1B-35c3b)', async ({ game: { page } }) => {
  const tris = (model: PropModel) => page.evaluate((m) => window.__BB__?.propTriangles(m) ?? 0, model);
  const check = async (model: PropModel, low: number, high: number) => {
    const n = await tris(model);
    expect(n, model).toBeGreaterThanOrEqual(low);
    expect(n, model).toBeLessThanOrEqual(high);
  };
  await page.evaluate(() => window.__BB__?.enterArea('rumah_pemain'));
  expect((await page.evaluate(() => window.__BB__?.models()))?.failed).toEqual([]);
  await check('bed', 3000, 7500);
  await check('wardrobe', 1000, 2000);
  await check('bookshelf', 2000, 3200);
  await check('vanity', 800, 2000);
  await page.evaluate(() => window.__BB__?.enterArea('kos_a'));
  await check('desk', 1000, 2200);
});

test('dapur dan kulkas memakai model 3D berlisensi yang tetap ringan (P1B-35c3c)', async ({ game: { page } }) => {
  const tris = (model: PropModel) => page.evaluate((m) => window.__BB__?.propTriangles(m) ?? 0, model);
  await page.evaluate(() => window.__BB__?.enterArea('rumah_pemain'));
  expect((await page.evaluate(() => window.__BB__?.models()))?.failed).toEqual([]);
  const kitchen = await tris('kitchen');
  const fridge = await tris('fridge');
  expect(kitchen).toBeGreaterThanOrEqual(1200);
  expect(kitchen).toBeLessThanOrEqual(2400);
  expect(fridge).toBeGreaterThanOrEqual(1500);
  expect(fridge).toBeLessThanOrEqual(2600);
});
