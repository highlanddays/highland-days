import { expect, test } from './fixtures';

for (const [area, spawn, maxCalls] of [
  ['sandbox', 'start', 100],
  ['lembang', 'start', 150],
  ['buahbatu', 'start', 300],
  ['rumah_pemain', 'pintu', 150],
] as const)
  test(`anggaran draw call ${area} ≤ ${String(maxCalls)} (geometri statis digabung, ADR-030)`, async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali per area');
    await page.evaluate(([a, s]) => window.__BB__?.enterArea(a, s), [area, spawn] as const);
    await page.waitForTimeout(500);
    const stats = await page.evaluate(() => window.__BB__?.renderStats());
    expect(stats?.calls).toBeGreaterThan(0);
    expect(stats?.calls).toBeLessThanOrEqual(maxCalls);
  });

test('jam manual (tes): layar hanya dirender ulang saat ada perubahan, bukan tiap frame', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox', 'start');
    window.__BB__?.manualTime(true);
  });
  await page.waitForTimeout(300);
  const before = (await page.evaluate(() => window.__BB__?.frames())) ?? 0;
  await page.waitForTimeout(2000);
  const idle = ((await page.evaluate(() => window.__BB__?.frames())) ?? 0) - before;
  expect(idle).toBeLessThanOrEqual(8);
  const moved = await page.evaluate(() => {
    const start = window.__BB__?.frames() ?? 0;
    window.__BB__?.advance(0.5);
    return (window.__BB__?.frames() ?? 0) - start;
  });
  expect(moved).toBeGreaterThanOrEqual(1);
});
