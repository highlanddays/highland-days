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
  await expect(hud).toHaveAttribute('aria-label', 'Jam game: 07:30, Rabu, 3 Panas, Tahun 1');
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

test('snapshot HUD jam', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('bandung', 'buahbatu');
    const api = window.__BB__;
    api?.setWorldTime(api.worldTimeAt(65, 18, 20));
    await api?.freeze(true);
  });
  await expect(page.getByTestId('clock-hud')).toHaveScreenshot('hud-jam.png');
});
