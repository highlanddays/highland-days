import { expect, pulau, test, watchConsole } from './fixtures';

test('?fps=1 membuka panel performa kecil yang tidak menutupi tombol, angka terisi dari frame nyata (P1B-22a)', async ({ page }) => {
  const problems: string[] = [];
  watchConsole(page, problems);
  await page.goto('/?cinematic=0&fps=1');
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'start'));
  const panel = page.getByTestId('perf-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(/\d+ FPS · [\d.]+ ms/);
  await expect(panel).toContainText(/p95 [\d.]+ ms · p99 [\d.]+ ms/);
  await expect(panel).toContainText(/Sentakan \(> \d+ ms\)/);
  await expect(panel).toContainText('GPU/peramban');
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.perf()))?.frames ?? 0).toBeGreaterThan(5);
  const perf = await page.evaluate(() => window.__BB__?.perf());
  expect(perf?.ms).toBeGreaterThan(0);
  expect(perf?.fps).toBeGreaterThanOrEqual(0);
  expect(perf?.p95).toBeGreaterThan(0);
  const box = await panel.boundingBox();
  for (const id of ['.settings-button', '.help-button']) {
    const other = await page.locator(id).boundingBox();
    if (!box || !other) continue;
    const overlap =
      box.x < other.x + other.width && other.x < box.x + box.width && box.y < other.y + other.height && other.y < box.y + box.height;
    expect(overlap, id).toBe(false);
  }
  await page.evaluate(() => window.__BB__?.shutdown());
  expect(problems).toEqual([]);
});

test('tanpa ?fps=1 panel tidak tampil, tetapi pengukur tetap mencatat bangun area & susun shader sebagai penyebab sentakan', async ({
  game: { page },
}, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'start'));
  await expect(page.getByTestId('perf-panel')).toHaveCount(0);
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.perf()))?.events.shader ?? 0).toBeGreaterThan(0);
  const before = (await page.evaluate(() => window.__BB__?.perf()))?.events.area ?? 0;
  await page.evaluate(([x, y]) => window.__BB__?.placePlayer(x, y, 's'), pulau(60, 60));
  await expect
    .poll(async () => (await page.evaluate(() => window.__BB__?.perf()))?.events.area ?? 0, { timeout: 30_000 })
    .toBeGreaterThan(before);
  const perf = await page.evaluate(() => window.__BB__?.perf());
  expect(Object.values(perf?.causes ?? {}).reduce((n, c) => n + c, 0)).toBe(perf?.janks);
  expect(Object.keys(perf?.causes ?? {}).sort()).toEqual(['area', 'chunk', 'gpu', 'other', 'shader', 'upload']);
  const { target } = (await page.evaluate(() => window.__BB__?.pacing())) ?? { target: 0 };
  expect(perf?.jankMs).toBe(target > 0 ? Math.max(50, Math.round(3000 / target)) : 50);
});

test('objek diam area tidak dihitung ulang tiap frame, termasuk potongan yang baru dimuat; panah pintu keluar tetap bergerak (P1B-22b2)', async ({
  game: { page },
}, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  const census = () => page.evaluate(() => window.__BB__?.sceneCensus() ?? []);
  const areaOf = async (id: string) => (await census()).find((c) => c.name === `area:${id}`);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'start'));
  await page.evaluate(([x, y]) => window.__BB__?.placePlayer(x, y, 's'), pulau(60, 60));
  await page.evaluate(() => window.__BB__?.settle());
  const city = await areaOf('bandung');
  expect(city?.nodes).toBeGreaterThan(1000);
  expect(city?.perFrame).toBe(0);
  expect((await census()).find((c) => c.name === 'player')?.perFrame).toBeGreaterThan(0);
  await page.evaluate(() => window.__BB__?.enterArea('kos_a', 'pintu'));
  const room = await areaOf('kos_a');
  expect(room?.perFrame).toBeGreaterThan(0);
  expect(room?.perFrame).toBeLessThan((room?.nodes ?? 0) / 4);
});
