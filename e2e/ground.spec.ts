import { expect, test } from './fixtures';

test('tanah memakai material PBR baru dengan semua lapisan tekstur (UV dunia, perpaduan halus)', async ({ game: { page } }) => {
  for (const area of ['lembang', 'buahbatu', 'rumah_pemain'] as const) {
    await page.evaluate((a) => window.__BB__?.enterArea(a), area);
    expect(await page.evaluate(() => window.__BB__?.terrain())).toMatchObject({ material: 'ground', layers: 14 });
  }
});

test('tekstur tanah diminta dengan versi (?v=) & format WebP', async ({ game: { page } }) => {
  const urls: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/textures/ground/')) urls.push(r.url());
  });
  await page.reload();
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  await page.evaluate(() => window.__BB__?.enterArea('sandbox'));
  expect(urls.length).toBeGreaterThanOrEqual(3);
  for (const u of urls) expect(u).toMatch(/\.webp\?v=/);
});

test('bangunan, jalan & pinggiran peta memakai material permukaan PBR (normal & roughness map)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('buahbatu'));
  const info = await page.evaluate(() => window.__BB__?.surfaces());
  expect(info?.ready).toBe(true);
  expect(info?.pbr).toBeGreaterThan(5);
});
