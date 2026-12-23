import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';

const box = async (l: Locator) => (await l.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('HUD jam: jam, hari, tanggal, musim & tahun dari jam bersama (P2-02)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  const hud = page.getByTestId('clock-hud');
  await expect(hud.locator('.clock-time')).toHaveText('10:00');
  await expect(hud.locator('.clock-date')).toHaveText('Senin, 1 Semi');
  await expect(hud.locator('.clock-year')).toHaveText('Tahun 1');
  const clock = await page.evaluate(() => {
    const api = window.__BB__;
    return api ? api.setWorldTime(api.worldTimeAt(31, 7, 37)) : null;
  });
  expect(clock).toEqual({ day: 3, season: 'summer', year: 1, minute: 7 * 60 + 37 });
  await expect(hud.locator('.clock-time')).toHaveText('07:30');
  await expect(hud.locator('.clock-date')).toHaveText('Rabu, 3 Panas');
  await expect(hud).toHaveAttribute(
    'aria-label',
    /^Jam game: 07:30, Rabu, 3 Panas, Tahun 1, cuaca (Cerah|Berawan|Hujan|Badai|Berkabut|Berangin|Bersalju)$/,
  );
  await page.evaluate(() => {
    const api = window.__BB__;
    api?.setWorldTime(api.worldTimeAt(31, 5, 50));
  });
  await expect(hud.locator('.clock-date')).toHaveText('Selasa, 2 Panas');
  await expect(hud.locator('.clock-time')).toHaveText('05:50');
  await page.evaluate(() => {
    const api = window.__BB__;
    api?.setWorldTime(api.worldTimeAt(113, 6, 0));
  });
  await expect(hud.locator('.clock-date')).toHaveText('Senin, 1 Semi');
  await expect(hud.locator('.clock-year')).toHaveText('Tahun 2');
});

test('HUD jam tidak menutupi tombol pengaturan, bantuan, atau kontrol sentuh; tidak ada di layar judul', async ({ game: { page } }) => {
  await expect(page.getByTestId('clock-hud')).toHaveCount(0);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  const hud = await box(page.getByTestId('clock-hud'));
  expect(hud.width).toBeGreaterThan(0);
  const viewport = page.viewportSize() ?? { width: 0, height: 0 };
  expect(hud.x + hud.width).toBeLessThanOrEqual(viewport.width);
  expect(hud.y).toBeGreaterThanOrEqual(0);
  for (const selector of ['.settings-button', '.help-button', '.touch-controls button', '.touch-stick']) {
    const items = page.locator(selector);
    for (let i = 0; i < (await items.count()); i++) {
      const other = await box(items.nth(i));
      if (other.width > 0) expect(overlaps(hud, other), `${selector} #${String(i)}`).toBe(false);
    }
  }
});

test('HUD jam: titik musim diganti ikon cuaca hari ini, matahari/bulan ikut jam (P2-02b)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  const icon = page.getByTestId('clock-hud').getByTestId('clock-weather');
  const at = (day: number, hour: number) =>
    page.evaluate(
      ([d, h]) => {
        const api = window.__BB__;
        api?.setWorldTime(api.worldTimeAt(d, h, 0));
      },
      [day, hour] as const,
    );
  const seen = new Set<string>();
  for (const day of [31, 32, 33, 34, 35, 36, 37, 38]) {
    await at(day, 12);
    await expect(page.locator('.clock-time')).toHaveText('12:00');
    await expect(icon).toBeVisible();
    const noon = (await icon.getAttribute('data-glyph')) ?? '';
    seen.add(noon);
    expect(['sun', 'cloudSun', 'rain', 'storm', 'fog', 'windy', 'snow']).toContain(noon);
    await at(day, 22);
    await expect(page.locator('.clock-time')).toHaveText('22:00');
    const night = (await icon.getAttribute('data-glyph')) ?? '';
    expect(night).toBe(noon === 'sun' ? 'moon' : noon === 'cloudSun' ? 'cloudMoon' : noon);
  }
  expect(seen.size).toBeGreaterThan(1);
  const hud = await page.getByTestId('clock-hud').boundingBox();
  const time = await page.locator('.clock-time').boundingBox();
  const box = await icon.boundingBox();
  expect(box && time && hud).toBeTruthy();
  if (box && time && hud) {
    expect(box.x).toBeGreaterThanOrEqual(hud.x);
    expect(box.x + box.width).toBeLessThan(time.x);
  }
});

test('snapshot HUD jam', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    window.__BB__?.setSeed(7);
    await window.__BB__?.enterArea('bandung', 'buahbatu');
    const api = window.__BB__;
    api?.setWorldTime(api.worldTimeAt(65, 18, 20));
    await api?.freeze(true);
  });
  await expect(page.getByTestId('clock-hud')).toHaveScreenshot('hud-jam.png');
});

test('build tes memakai benih dunia tetap: ikon cuaca sama setiap kali game dimuat (P1B-05j)', async ({ game: { page } }) => {
  const glyph = async () => {
    await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
    await page.evaluate(() => {
      const api = window.__BB__;
      api?.setWorldTime(api.worldTimeAt(1, 10, 0));
    });
    await expect(page.locator('.clock-time')).toHaveText('10:00');
    return page.getByTestId('clock-hud').getByTestId('clock-weather').getAttribute('data-glyph');
  };
  expect(await glyph()).toBe('sun');
  await page.reload();
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  expect(await glyph()).toBe('sun');
});
