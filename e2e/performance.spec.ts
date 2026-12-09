import { RENDER_BUDGET } from '../src/config/graphics';
import { expect, test } from './fixtures';

for (const [area, spawn, maxCalls] of [
  ['sandbox', 'start', 100],
  ['bandung', 'lembang', RENDER_BUDGET.calls],
  ['bandung', 'buahbatu', RENDER_BUDGET.calls],
  ['rumah_pemain', 'pintu', 150],
] as const)
  test(`anggaran draw call ${area}/${spawn} ≤ ${String(maxCalls)} (geometri statis digabung, ADR-030)`, async ({
    game: { page },
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali per area');
    await page.evaluate(([a, s]) => window.__BB__?.enterArea(a, s), [area, spawn] as const);
    await page.waitForTimeout(500);
    const stats = await page.evaluate(() => window.__BB__?.renderStats());
    expect(stats?.calls).toBeGreaterThan(0);
    expect(stats?.calls).toBeLessThanOrEqual(maxCalls);
    expect(stats?.triangles).toBeLessThanOrEqual(RENDER_BUDGET.triangles);
  });

test('pass bayangan memakai proksi per sel: mesh gabungan buram tidak digambar ulang satu per satu (P1B-11a)', async ({
  game: { page },
}) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await page.waitForTimeout(500);
  const parts = (await page.evaluate(() => window.__BB__?.renderBreakdown())) ?? {};
  const calls = (key: string) =>
    Object.entries(parts)
      .filter(([k]) => k === key || k.startsWith(key + '@'))
      .reduce((n, [, v]) => n + v.calls, 0);
  expect(calls('shadow:shadow-proxy')).toBeGreaterThan(0);
  expect(calls('shadow-proxy'), 'proksi tidak tampak di kamera utama').toBe(0);
  expect(calls('shadow:merged')).toBeLessThan(calls('merged'));
});

test('jam manual (tes): layar hanya dirender ulang saat ada perubahan, bukan tiap frame; advance menjadwalkan, bukan menggambar', async ({
  game: { page },
}) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox', 'start');
    window.__BB__?.manualTime(true);
  });
  await page.waitForTimeout(300);
  const before = (await page.evaluate(() => window.__BB__?.frames())) ?? 0;
  await page.waitForTimeout(2000);
  const idle = ((await page.evaluate(() => window.__BB__?.frames())) ?? 0) - before;
  expect(idle).toBeLessThanOrEqual(8);
  const { start, immediate } = await page.evaluate(() => {
    const frames = window.__BB__?.frames() ?? 0;
    window.__BB__?.advance(0.5);
    return { start: frames, immediate: (window.__BB__?.frames() ?? 0) - frames };
  });
  expect(immediate, 'advance tidak menggambar langsung (frame menumpuk di compositor SwiftShader)').toBe(0);
  await expect.poll(async () => ((await page.evaluate(() => window.__BB__?.frames())) ?? 0) - start).toBeGreaterThanOrEqual(1);
});
