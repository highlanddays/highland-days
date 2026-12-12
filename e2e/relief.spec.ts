import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const lighting = (page: Page) => page.evaluate(() => window.__BB__?.lighting());
const ratio = async (page: Page) => (await page.evaluate(() => window.__BB__?.view()))?.ratio ?? 0;

test('penyelamat kualitas turun bertahap: SSAO mati dulu, lalu resolusi, bayangan & hiasan jauh; kembali penuh saat stabil (P1B-22c2)', async ({
  game: { page },
}, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  test.setTimeout(120_000);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  await page.evaluate(() => window.__BB__?.setGraphics({ tier: 'high', fx: true }));
  await expect.poll(async () => (await lighting(page))?.passes, { timeout: 20_000 }).toEqual(['scene', 'water', 'ssao', 'bloom+grade+agx']);
  const full = { ratio: await ratio(page), shadowMap: (await lighting(page))?.shadowMap, grass: (await lighting(page))?.grass };
  expect(full.shadowMap).toBe(2048);
  const levels = (await page.evaluate(() => window.__BB__?.graphics()))?.reliefLevels ?? 0;
  expect(levels).toBe(7);
  await page.evaluate(() => window.__BB__?.setRelief(1));
  await expect.poll(async () => (await lighting(page))?.passes, { timeout: 20_000 }).toEqual(['scene', 'water', 'bloom+grade+agx']);
  expect(await ratio(page)).toBeCloseTo(full.ratio, 3);
  await page.evaluate(() => window.__BB__?.setRelief(3));
  await expect.poll(() => ratio(page)).toBeCloseTo(full.ratio * 0.8, 2);
  expect((await lighting(page))?.shadowMap).toBe(2048);
  await page.evaluate((n) => window.__BB__?.setRelief(n - 1), levels);
  await expect.poll(() => ratio(page)).toBeCloseTo(full.ratio * 0.7, 2);
  const low = await lighting(page);
  expect(low?.shadowMap).toBe(1024);
  expect(full.grass).toBe(1);
  expect(low?.grass).toBe(0.6);
  expect(low?.waterView).toBe(2);
  const stats = await page.evaluate(() => window.__BB__?.renderStats());
  expect(stats?.calls).toBeGreaterThan(0);
  await page.evaluate(() => window.__BB__?.setRelief(0));
  await expect.poll(async () => (await lighting(page))?.passes, { timeout: 20_000 }).toEqual(['scene', 'water', 'ssao', 'bloom+grade+agx']);
  await expect.poll(() => ratio(page)).toBeCloseTo(full.ratio, 3);
  expect((await lighting(page))?.shadowMap).toBe(2048);
  expect((await lighting(page))?.grass).toBe(full.grass);
  await page.evaluate(() => window.__BB__?.setGraphics({ tier: 'balanced' }));
  expect((await page.evaluate(() => window.__BB__?.graphics()))?.relief).toBe(0);
});

test('snapshot Lembang siang di tingkat penyelamat terberat: tetap rapi, tekstur & cahaya sama (P1B-22c2)', async ({
  game: { page },
}, info) => {
  test.skip(info.project.name !== 'desktop', 'snapshot efek cukup di desktop');
  test.setTimeout(120_000);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('bandung', 'lembang');
    await window.__BB__?.setHour(12.5);
    await window.__BB__?.setGraphics({ tier: 'high' });
    await window.__BB__?.freeze(true);
    await window.__BB__?.setFx(true);
    const levels = window.__BB__?.graphics().reliefLevels ?? 1;
    await window.__BB__?.setRelief(levels - 1);
    await window.__BB__?.freeze(true);
  });
  await expect.poll(async () => (await lighting(page))?.passes.length, { timeout: 20_000 }).toBe(3);
  await expect(page).toHaveScreenshot('lembang-penyelamat-terberat.png', { maxDiffPixelRatio: 0.01, timeout: 60_000 });
});
