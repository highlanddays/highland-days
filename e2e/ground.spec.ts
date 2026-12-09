import { expect, test } from './fixtures';

test('tanah memakai material PBR baru dengan semua lapisan tekstur (UV dunia, perpaduan halus)', async ({ game: { page } }) => {
  for (const area of ['bandung', 'rumah_pemain'] as const) {
    await page.evaluate((a) => window.__BB__?.enterArea(a, a === 'bandung' ? 'lembang' : undefined), area);
    expect(await page.evaluate(() => window.__BB__?.terrain())).toMatchObject({ material: 'ground', layers: 14 });
  }
});

test('tekstur tanah diminta dengan versi (?v=) & format KTX2', async ({ game: { page } }) => {
  const urls: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/textures/ground/')) urls.push(r.url());
  });
  await page.reload();
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  expect(urls.length).toBeGreaterThanOrEqual(3);
  for (const u of urls) expect(u).toMatch(/\.ktx2\?v=/);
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

test('interior memakai lantai foto & perabot berbahan kayu, kain & logam PBR (P1B-07a5c)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('rumah_pemain'));
  const materials = (await page.evaluate(() => window.__BB__?.materials())) ?? [];
  for (const name of ['look:wood', 'look:carpet', 'ground']) expect(materials).toContain(name);
  expect(materials.some((m) => m.startsWith('metal:'))).toBe(true);
  const info = await page.evaluate(() => window.__BB__?.surfaces());
  expect(info?.pbr).toBeGreaterThan(10);
});
