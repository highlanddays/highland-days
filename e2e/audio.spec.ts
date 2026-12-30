import type { Page } from '@playwright/test';
import { manual, step, until } from './clock';
import { buahbatu, expect, lembang, pulau, test } from './fixtures';

const HOUR_SWITCH_MS = 30_000;
const audio = (page: Page) => page.evaluate(() => window.__BB__?.audio() ?? null);
const played = async (page: Page, prefix: string) =>
  Object.entries((await audio(page))?.played ?? {})
    .filter(([id]) => id.startsWith(prefix))
    .reduce((n, [, c]) => n + c, 0);

test('tab Suara: matikan efek suara & ubah volume, langsung tersimpan dan bertahan setelah muat ulang', async ({ game: { page } }) => {
  await page.locator('.settings-button').click();
  await page.locator('.settings-tab[data-tab="audio"]').click();
  await expect(page.locator('.settings-tab[data-tab="audio"]')).toHaveAttribute('aria-selected', 'true');
  const toggle = page.locator('[data-audio-toggle="sfx"]');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.settings-volume[data-audio="sfx"]')).toBeDisabled();
  await page.locator('.settings-volume[data-audio="ambience"]').fill('40');
  await expect.poll(async () => (await audio(page))?.settings.ambience.volume).toBeCloseTo(0.4);
  expect((await audio(page))?.settings.sfx.on).toBe(false);
  await page.reload();
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  expect((await audio(page))?.settings).toMatchObject({ sfx: { on: false }, ambience: { volume: 0.4 } });
});

test('audio aktif setelah interaksi pertama; klik tombol UI berbunyi', async ({ game: { page } }) => {
  expect((await audio(page))?.unlocked).toBe(false);
  await page.locator('.settings-button').click();
  await expect.poll(async () => (await audio(page))?.unlocked, { timeout: 10_000 }).toBe(true);
  await page.locator('.settings-close').click();
  await expect.poll(async () => (await audio(page))?.played.ui_click ?? 0).toBeGreaterThan(0);
  expect(['ogg', 'm4a']).toContain((await audio(page))?.format);
});

test('langkah kaki berbunyi mengikuti permukaan: langkah darat, cipratan di air dangkal', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(31, 16.5, 's');
  });
  await page.keyboard.press('KeyQ');
  await expect.poll(async () => (await audio(page))?.unlocked, { timeout: 10_000 }).toBe(true);
  await manual(page);
  await page.keyboard.down('KeyS');
  expect(await until(page, async () => (await played(page, 'step_')) - (await played(page, 'step_water')) > 0, 3)).toBe(true);
  await page.keyboard.up('KeyS');
  await page.evaluate(() => window.__BB__?.placePlayer(28.5, 19.5, 'e'));
  await step(page, 0.1);
  expect((await page.evaluate(() => window.__BB__?.water()))?.inWater).toBe(true);
  await page.keyboard.down('KeyD');
  expect(await until(page, async () => (await played(page, 'step_water')) > 0, 3)).toBe(true);
  await page.keyboard.up('KeyD');
  await step(page, 2 / 60);
  const still = await played(page, 'step_');
  await step(page, 0.8);
  expect(await played(page, 'step_')).toBe(still);
});

test('gemericik sungai makin keras saat mendekat, curug terdengar di dekat air terjun', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  await page.keyboard.press('KeyQ');
  await expect.poll(async () => (await audio(page))?.unlocked, { timeout: 10_000 }).toBe(true);
  await manual(page);
  const level = async (id: string) => (await audio(page))?.loops[id] ?? 0;
  const place = async (x: number, y: number) => {
    await page.evaluate(([px, py]) => window.__BB__?.placePlayer(px, py, 's'), lembang(x, y));
    await page.evaluate(() => window.__BB__?.settle());
    await step(page, 0.1);
  };
  await place(40.5, 30.5);
  await expect.poll(() => level('amb_stream'), { timeout: 10_000 }).toBeLessThan(0.1);
  expect(await level('amb_waterfall')).toBeLessThan(0.1);
  await place(23.5, 18.5);
  await expect.poll(() => level('amb_stream'), { timeout: 10_000 }).toBeGreaterThan(0.6);
  await place(15, 5.5);
  await expect.poll(() => level('amb_waterfall'), { timeout: 10_000 }).toBeGreaterThan(0.6);
});

test('kolam taman Buahbatu bunyi riak tenang, bukan gemericik sungai', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await page.keyboard.press('KeyQ');
  await expect.poll(async () => (await audio(page))?.unlocked, { timeout: 10_000 }).toBe(true);
  await manual(page);
  await page.evaluate(([x, y]) => window.__BB__?.placePlayer(x, y, 's'), buahbatu(39.5, 28.5));
  await page.evaluate(() => window.__BB__?.settle());
  await step(page, 0.1);
  await expect.poll(async () => (await audio(page))?.loops.amb_pond ?? 0, { timeout: 10_000 }).toBeGreaterThan(0.3);
  expect((await audio(page))?.loops.amb_stream ?? 0).toBe(0);
});

test('musik: lagu judul di layar judul, lalu berganti mengikuti jam di dunia', async ({ game: { page } }) => {
  test.setTimeout(120_000);
  const music = async () => (await audio(page))?.music;
  await page.locator('.settings-button').click();
  await page.locator('.settings-close').click();
  await expect.poll(async () => (await music())?.mood, { timeout: 10_000 }).toBe('title');
  await expect.poll(async () => (await music())?.playing, { timeout: 15_000 }).toBe(true);
  expect((await music())?.track).toBe('title');
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  await expect.poll(async () => (await music())?.mood, { timeout: 10_000 }).toBe('day');
  expect(['day_fields', 'day_shepherd']).toContain((await music())?.track);
  await page.evaluate(() => window.__BB__?.setHour(17.5));
  await expect.poll(async () => (await music())?.track, { timeout: HOUR_SWITCH_MS }).toBe('evening_pastoral');
  await page.evaluate(() => window.__BB__?.setHour(22));
  await expect.poll(async () => (await music())?.track, { timeout: HOUR_SWITCH_MS }).toBe('night_bedtime');
  await expect.poll(async () => (await music())?.playing, { timeout: 15_000 }).toBe(true);
});

test.describe('di atas layar judul sinematik', () => {
  test.use({ cinematic: true });

  test('snapshot tab Suara', async ({ game: { page } }) => {
    await page.locator('.settings-button').click();
    await page.locator('.settings-tab[data-tab="audio"]').click();
    await expect(page.locator('.settings-volume')).toHaveCount(4);
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot('menu-suara.png', { mask: [page.locator('.version-badge')] });
  });
});

test('pantai laut: debur laut terdengar, ombak pecah & surut berbunyi mengikuti jadwal; di pegunungan sunyi (P1B-23c)', async ({
  game: { page },
}, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
  test.setTimeout(240_000);
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung', 'start');
      window.__BB__?.placePlayer(x, y, 's');
      await window.__BB__?.settle();
    },
    pulau(196, 284.6),
  );
  await page.keyboard.press('KeyQ');
  await expect.poll(async () => (await audio(page))?.unlocked, { timeout: 10_000 }).toBe(true);
  await manual(page);
  const base = (await page.evaluate(() => window.__BB__?.worldTimeAt(1, 9))) ?? 0;
  const run = (from: number, seconds: number) =>
    page.evaluate(
      ([start, total]) => {
        for (let t = 0; t <= total; t += 0.1) {
          window.__BB__?.setWorldTime(start + t * 1000);
          window.__BB__?.advance(0.05);
        }
      },
      [from, seconds] as const,
    );
  await run(base, 1);
  await expect.poll(async () => (await audio(page))?.loops.amb_sea ?? 0, { timeout: 10_000 }).toBeGreaterThan(0.8);
  expect((await audio(page))?.loops.amb_stream ?? 0).toBe(0);
  const crash0 = await played(page, 'surf_crash');
  const hiss0 = await played(page, 'surf_hiss');
  await run(base + 1000, 30);
  expect((await played(page, 'surf_crash')) - crash0).toBeGreaterThanOrEqual(3);
  expect((await played(page, 'surf_hiss')) - hiss0).toBeGreaterThanOrEqual(3);
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung', 'lembang');
      window.__BB__?.placePlayer(x, y, 's');
      await window.__BB__?.settle();
    },
    lembang(40.5, 30.5),
  );
  await run(base + 40_000, 1);
  await expect.poll(async () => (await audio(page))?.loops.amb_sea ?? 1, { timeout: 10_000 }).toBe(0);
  const crash1 = await played(page, 'surf_crash');
  await run(base + 41_000, 20);
  expect(await played(page, 'surf_crash')).toBe(crash1);
});
