import { expect, test, watchConsole } from './fixtures';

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
  await expect(panel).toContainText(/p95 [\d.]+ ms/);
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.perf()))?.frames ?? 0).toBeGreaterThan(5);
  const perf = await page.evaluate(() => window.__BB__?.perf());
  expect(perf?.fps).toBeGreaterThan(0);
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
  await page.evaluate(() => window.__BB__?.placePlayer(60, 60, 's'));
  await expect
    .poll(async () => (await page.evaluate(() => window.__BB__?.perf()))?.events.area ?? 0, { timeout: 30_000 })
    .toBeGreaterThan(before);
  const perf = await page.evaluate(() => window.__BB__?.perf());
  const causes = perf?.causes ?? { area: 0, shader: 0, other: 0 };
  expect(causes.area + causes.shader + causes.other).toBe(perf?.janks);
});
