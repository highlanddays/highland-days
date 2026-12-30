import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

test.use({ cinematic: true });

const area = (page: Page) => page.evaluate(() => window.__BB__?.player()?.area ?? null);

test('logo judul: gambar logo termuat utuh, memuat judul & tagline, tidak menutupi ajakan mulai', async ({ game: { page } }) => {
  const img = page.locator('.logo-img');
  await expect(img).toHaveAttribute('alt', 'Highland Days: Back to Bandung');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth)).toBe(960);
  await expect(page.locator('.title-tagline')).toHaveCount(0);
  const box = await img.boundingBox();
  const start = await page.locator('.title-start').boundingBox();
  const view = page.viewportSize();
  expect(box && start && view).toBeTruthy();
  if (!box || !start || !view) return;
  expect(box.height).toBeGreaterThan(view.height * 0.45);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width);
  expect(box.y + box.height).toBeLessThanOrEqual(start.y);
  expect(start.y + start.height).toBeLessThanOrEqual(view.height);
});

test('tekan tombol apa saja → masuk Buahbatu', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'keyboard di desktop');
  await expect(page.locator('.title-start')).toHaveText('Tekan tombol apa saja');
  await page.keyboard.press('KeyK');
  await expect.poll(() => area(page), { timeout: 15_000 }).toBe('bandung');
  await expect(page.locator('.title-overlay')).toHaveCount(0);
});

test('HP: ketuk layar → masuk Buahbatu', async ({ game: { page } }, info) => {
  test.skip(info.project.name === 'desktop', 'sentuhan di HP');
  await expect(page.locator('.title-start')).toHaveText('Ketuk layar untuk mulai');
  await page.touchscreen.tap(200, 150);
  await expect.poll(() => area(page), { timeout: 15_000 }).toBe('bandung');
});

test('layar judul: kamera sinematik terbang di dunia asli (Lembang), tanpa karakter', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page.locator('.title-overlay')).toBeVisible();
  const state = await page.evaluate(() => window.__BB__?.showcase());
  expect(state).toMatchObject({ active: true, area: 'bandung', player: false });
  await expect(page).toHaveScreenshot('judul-logo.png', { mask: [page.locator('.version-badge')] });
});

test('kamera judul bergerak pelan mengitari Lembang, lalu mode sinematik berhenti saat masuk game', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  const camera = async () => (await page.evaluate(() => window.__BB__?.showcase()))?.camera ?? [0, 0, 0];
  const a = await camera();
  const moved = async () => {
    const b = await camera();
    return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  };
  await expect.poll(moved, { timeout: 60_000 }).toBeGreaterThan(2);
  expect(await moved()).toBeLessThan(40);
  await page.keyboard.press('KeyK');
  await expect.poll(() => area(page), { timeout: 40_000 }).toBe('bandung');
  expect(await page.evaluate(() => window.__BB__?.showcase())).toMatchObject({ active: false, area: 'bandung', player: true });
});

test('setelah masuk dunia, tombol & ketukan tidak memicu "mulai" lagi (tidak kembali ke Buahbatu)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  await page.keyboard.press('KeyK');
  await page.mouse.click(300, 200);
  await page.waitForTimeout(1500);
  expect(await area(page)).toBe('bandung');
  expect((await page.evaluate(() => window.__BB__?.travel()))?.trips).toBe(0);
});

test('logo tetap emas & terbaca saat animasi berjalan (bukan hanya saat gerak dikurangi)', async ({ game: { page } }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  await page.evaluate(() => window.__BB__?.freeze(true));
  await page.waitForTimeout(1500);
  const anim = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).animationName);
  expect(await anim('.logo')).toBe('logo-drop');
  expect(await anim('.logo-img')).toBe('logo-bob');
  const clip = await page.locator('.logo-img').boundingBox();
  expect(clip).not.toBeNull();
  const shot = (await page.screenshot({ animations: 'allow', ...(clip ? { clip } : {}) })).toString('base64');
  const gold = await page.evaluate(async (data) => {
    const blob = await (await fetch(`data:image/png;base64,${data}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    ctx.drawImage(bitmap, 0, 0);
    const px = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
    let hits = 0;
    for (let i = 0; i < px.length; i += 4) {
      const [r = 0, g = 0, b = 0] = [px[i], px[i + 1], px[i + 2]];
      if (r > 220 && g > 150 && b < 170) hits++;
    }
    return hits / (px.length / 4);
  }, shot);
  expect(gold).toBeGreaterThan(0.1);
});

test('font UI bersih: teks Nunito, judul & tombol mulai Fredoka', async ({ game: { page } }) => {
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(async () => {
    await Promise.all([document.fonts.load('400 16px Nunito'), document.fonts.load('600 16px Fredoka')]);
    const family = (selector: string) => {
      const el = document.querySelector(selector);
      return el ? getComputedStyle(el).fontFamily : null;
    };
    return {
      loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')),
      ui: family('#ui'),
      start: family('.title-start'),
      smoothing: getComputedStyle(document.querySelector('#ui') ?? document.body).getPropertyValue('-webkit-font-smoothing'),
    };
  });
  expect(fonts.loaded).toEqual(expect.arrayContaining(['Nunito', 'Fredoka']));
  expect(fonts.ui).toMatch(/^"?Nunito/);
  expect(fonts.start).toMatch(/^"?Fredoka/);
  expect(fonts.smoothing).toBe('antialiased');
  await page.locator('.settings-button').click();
  const title = await page.locator('.settings-title').evaluate((el) => getComputedStyle(el).fontFamily);
  expect(title).toMatch(/^"?Fredoka/);
});
