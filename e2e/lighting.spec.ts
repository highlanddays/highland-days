import type { Page } from '@playwright/test';
import { RENDER_BUDGET } from '../src/config/graphics';
import { expect, test } from './fixtures';

const lighting = (page: Page) => page.evaluate(() => window.__BB__?.lighting() ?? null);

test('cahaya mengikuti jam: siang terang, malam biru redup, langit gradasi tampil di luar ruangan', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  expect(await lighting(page)).toMatchObject({ hour: 10, phase: 'morning', sky: true, fx: false });
  await page.evaluate(() => window.__BB__?.setHour(12.5));
  const noon = await lighting(page);
  await page.evaluate(() => window.__BB__?.setHour(22));
  const night = await lighting(page);
  expect(noon?.phase).toBe('noon');
  expect(night?.phase).toBe('night');
  expect(noon?.sunIntensity).toBeGreaterThan((night?.sunIntensity ?? 0) * 2);
  const blue = (c: number) => (c & 0xff) - ((c >> 16) & 0xff);
  expect(blue(night?.fog ?? 0)).toBeGreaterThan(0);
  expect(night?.shadowRadius).toBeGreaterThan(1);
});

test('tone mapping AgX: kabut atmosfer tampil konsisten dengan & tanpa efek (kabut dipasang setelah tone mapping bila efek mati)', async ({
  game: { page },
}, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('bandung', 'lembang');
    await window.__BB__?.setHour(16.25);
  });
  await expect.poll(async () => (await lighting(page))?.fogShown).toBe((await lighting(page))?.fogRaw);
  await page.evaluate(() => window.__BB__?.setFx(true));
  await expect.poll(async () => (await lighting(page))?.passes.length, { timeout: 20_000 }).toBe(4);
  await expect.poll(async () => (await lighting(page))?.fogShown).not.toBe((await lighting(page))?.fogRaw);
  await page.evaluate(() => window.__BB__?.setFx(false));
  await expect.poll(async () => (await lighting(page))?.fogShown).toBe((await lighting(page))?.fogRaw);
});

test('langit atmosfer fisik + peta lingkungan: siang memakai langit, malam palet, di dalam rumah memakai ruangan', async ({
  game: { page },
}) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('bandung', 'lembang');
    await window.__BB__?.setHour(12.5);
  });
  await expect.poll(async () => (await lighting(page))?.env).toBe('sky');
  const noon = await lighting(page);
  expect(noon?.daylight).toBe(1);
  expect(noon?.envIntensity).toBeGreaterThan(0);
  const channel = (c: number, shift: number) => (c >> shift) & 0xff;
  expect(channel(noon?.fogRaw ?? 0, 0)).toBeGreaterThan(170);
  await page.evaluate(() => window.__BB__?.setHour(22));
  const night = await lighting(page);
  expect(night?.daylight).toBe(0);
  expect(channel(night?.fogRaw ?? 0, 0)).toBeGreaterThan(channel(night?.fogRaw ?? 0, 16));
  await page.evaluate(() => window.__BB__?.enterArea('rumah_pemain', 'pintu'));
  await expect.poll(async () => (await lighting(page))?.env).toBe('room');
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  await expect.poll(async () => (await lighting(page))?.env).toBe('sky');
});

test('di dalam rumah langit disembunyikan dan cahaya tidak ikut malam', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.setHour(22);
    await window.__BB__?.enterArea('rumah_pemain', 'pintu');
  });
  const inside = await lighting(page);
  expect(inside?.sky).toBe(false);
  expect(inside?.sunIntensity).toBeGreaterThan(1.5);
});

test('efek pasca-proses aktif: SSAO, bloom, grading (tanpa tilt-shift); draw call scene tetap dihitung', async ({
  game: { page },
}, info) => {
  test.skip(info.project.name !== 'desktop', 'tingkat Tinggi cukup sekali');
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await page.evaluate(() => window.__BB__?.setFx(true));
  await expect.poll(async () => (await lighting(page))?.passes, { timeout: 20_000 }).toEqual(['scene', 'water', 'ssao', 'bloom+grade+agx']);
  await expect
    .poll(async () => (await page.evaluate(() => window.__BB__?.renderStats()))?.calls ?? 0, { timeout: 20_000 })
    .toBeGreaterThan(0);
  const stats = await page.evaluate(() => window.__BB__?.renderStats());
  expect(stats?.calls).toBeLessThanOrEqual(RENDER_BUDGET.calls);
  await page.evaluate(() => window.__BB__?.setFx(false));
  expect((await lighting(page))?.passes).toEqual([]);
});

for (const [name, hour] of [
  ['pagi', 6.5],
  ['siang', 12.5],
  ['sore', 17.4],
  ['malam', 22],
] as const)
  test(`snapshot Lembang ${name} dengan efek lengkap`, async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'snapshot efek cukup di desktop');
    test.setTimeout(120_000);
    await page.evaluate(async (h) => {
      await window.__BB__?.enterArea('bandung', 'lembang');
      await window.__BB__?.setHour(h);
      await window.__BB__?.setFx(true);
    }, hour);
    await expect.poll(async () => (await lighting(page))?.passes.length, { timeout: 20_000 }).toBe(4);
    await page.waitForTimeout(500);
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`lembang-${name}.png`, { maxDiffPixelRatio: 0.01, timeout: 60_000 });
  });

test('air memantulkan & membiaskan sekitar sesuai tingkat: Tinggi pantulan ruang layar, Seimbang pembiasan, Rendah langit saja (P1B-07d2)', async ({
  game: { page },
}, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  test.setTimeout(120_000);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  const view = async () => (await page.evaluate(() => window.__BB__?.lighting()))?.waterView;
  for (const [tier, mode, passes] of [
    ['high', 2, ['scene', 'water', 'ssao', 'bloom+grade+agx']],
    ['balanced', 1, ['scene', 'water', 'ssao', 'bloom+grade+agx']],
    ['low', 0, ['scene', 'bloom+grade+agx']],
  ] as const) {
    await page.evaluate((t) => window.__BB__?.setGraphics({ tier: t, fx: true }), tier);
    await expect.poll(async () => (await page.evaluate(() => window.__BB__?.lighting()))?.passes, { timeout: 20_000 }).toEqual(passes);
    await expect.poll(view, { timeout: 10_000 }).toBe(mode);
    const stats = await page.evaluate(() => window.__BB__?.renderStats());
    expect(stats?.calls).toBeLessThanOrEqual(300);
  }
  await page.evaluate(() => window.__BB__?.setGraphics({ fx: false }));
  await expect.poll(view).toBe(0);
});
