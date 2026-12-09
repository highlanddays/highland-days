import { expect, test } from './fixtures';

test.describe('judul', () => {
  test.use({ cinematic: true });
  test('ukur', async ({ game: { page } }) => {
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.__BB__?.freeze(true));
    const st = await page.evaluate(() => window.__BB__?.renderStats());
    const ms = await page.evaluate(() => window.__BB__?.frameTime(5));
    const br = (await page.evaluate(() => window.__BB__?.renderBreakdown())) ?? {};
    const terrain = Object.entries(br)
      .filter(([k]) => k.includes('terrain'))
      .map(([k, v]) => `${k}:${String(v.calls)}/${String(v.triangles)}`);
    console.log(`TITLE calls=${String(st?.calls)} tris=${String(st?.triangles)} frame=${ms?.toFixed(1)} ${terrain.join(' ')}`);
    expect(true).toBe(true);
  });
});
