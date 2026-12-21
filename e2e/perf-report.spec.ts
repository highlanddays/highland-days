import type { Request } from '@playwright/test';
import { expect, test } from './fixtures';

const URL = 'https://laporan.contoh.test';

test('laporan performa anonim: dikirim ke tabel lewat REST tanpa data pribadi; mati di Pengaturan = tidak dikirim (P1B-22e)', async ({
  game: { page },
}, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  const requests: Request[] = [];
  await page.route(`${URL}/**`, async (route) => {
    requests.push(route.request());
    await route.fulfill({ status: 201, body: '' });
  });
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'start'));
  await page.evaluate(() => {
    window.__BB__?.perfFeed(2400, 16.7);
  });
  const preview = await page.evaluate(() => window.__BB__?.perfReport());
  expect(preview).toMatchObject({ area: 'bandung', tier: 'high', touch: false });
  expect(preview?.seconds).toBeGreaterThanOrEqual(40);
  expect(preview).toMatchObject({
    p99: expect.any(Number),
    jank_ms: expect.any(Number),
    jank_chunk: expect.any(Number),
    jank_upload: expect.any(Number),
    jank_gpu: expect.any(Number),
  });
  const first = await page.evaluate((u) => window.__BB__?.sendPerfReport(u), URL);
  expect(first?.sent).toBe(1);
  await expect.poll(() => requests.length).toBe(1);
  const request = requests[0];
  expect(request?.url()).toBe(`${URL}/rest/v1/perf_reports`);
  expect(request?.method()).toBe('POST');
  expect(request?.headers().prefer).toBe('return=minimal');
  const body = request?.postDataJSON() as Record<string, unknown>;
  expect(Object.keys(body).sort()).toEqual(Object.keys(first?.row ?? {}).sort());
  const text = JSON.stringify(body).toLowerCase();
  for (const word of ['email', 'name', 'nama', 'player', 'user', '"x"', '"y"']) expect(text).not.toContain(word);
  await page.locator('.settings-button').click();
  await page.locator('.settings-choice[data-setting="report"][data-value="false"]').click();
  await expect(page.getByText('Laporan performa anonim')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    window.__BB__?.perfFeed(2400, 16.7);
  });
  const second = await page.evaluate((u) => window.__BB__?.sendPerfReport(u), URL);
  expect(second?.row).toBeNull();
  expect(second?.sent).toBe(1);
  expect(await page.evaluate(() => window.__BB__?.perfReport())).toBeNull();
  expect(requests).toHaveLength(1);
});
