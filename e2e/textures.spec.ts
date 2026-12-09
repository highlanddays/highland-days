import { expect, test, watchConsole } from './fixtures';

test('tekstur tanah & permukaan dimuat dari KTX2 bermipmap (terkompresi GPU bila didukung)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  const info = await page.evaluate(() => window.__BB__?.textures());
  expect(info?.ground).toMatchObject({ size: 1024, layers: 14, levels: 11 });
  expect(info?.ground.compressed).toBe(info?.gpu);
  expect(info?.surfaces).toMatchObject({ ready: true, size: 1024 });
  expect(info?.surfaces.compressed).toBe(info?.gpu);
  expect(info?.files).toEqual(['textures/ground/albedo-1024.ktx2', 'textures/ground/normal-1024.ktx2', 'textures/ground/orm-1024.ktx2']);
  expect((await page.evaluate(() => window.__BB__?.surfaces()))?.pbr).toBeGreaterThan(0);
});

test('tingkat Rendah: hanya tekstur 512 yang diunduh & dipakai', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  const problems: string[] = [];
  watchConsole(page, problems);
  const ktx: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes('.ktx2')) ktx.push(new URL(url).pathname);
  });
  await page.goto('/?gfx=low');
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  await page.evaluate(() => window.__BB__?.enterArea('sandbox', 'start'));
  const textures = await page.evaluate(() => window.__BB__?.textures());
  expect(textures?.ground).toMatchObject({ size: 512, layers: 14, levels: 10 });
  expect(textures?.surfaces.size).toBe(512);
  expect(ktx.length).toBeGreaterThanOrEqual(6);
  expect(ktx.every((path) => path.endsWith('-512.ktx2'))).toBe(true);
  expect(problems).toEqual([]);
});
