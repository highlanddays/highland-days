import { expect, test } from './fixtures';

test('semua model .glb (meshopt + KTX2) termuat tanpa error', async ({ game: { page } }) => {
  const info = await page.evaluate(() => window.__BB__?.models());
  expect(info?.failed).toEqual([]);
  expect(info?.files).toBeGreaterThanOrEqual(41);
  expect(info?.meshes).toBeGreaterThan(info?.files ?? 0);
});

test('model diminta sudah terkompresi meshopt (tanpa PNG terpisah selain peta bagian maskot)', async ({ game: { page } }) => {
  const requests: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (path.includes('/models/')) requests.push(path);
  });
  await page.reload();
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  expect(requests.some((p) => p.endsWith('.glb'))).toBe(true);
  const regions = /\/models\/avatars\/base-(male|female)-regions\.png$/;
  expect(requests.filter((p) => p.endsWith('.png') && !regions.test(p))).toEqual([]);
  expect(requests.some((p) => regions.test(p))).toBe(true);
  expect(requests.some((p) => /\/models\/avatars\/base-male(-\d+)?\.glb$/.test(p))).toBe(true);
});
