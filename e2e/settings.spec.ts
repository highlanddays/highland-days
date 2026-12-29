import type { Page } from '@playwright/test';
import { hold, manual } from './clock';
import { expect, test } from './fixtures';

const graphics = (page: Page) => page.evaluate(() => window.__BB__?.graphics() ?? null);
const choice = (page: Page, setting: string, value: string) =>
  page.locator(`.settings-choice[data-setting="${setting}"][data-value="${value}"]`);

test('menu grafis di layar judul: buka tanpa memulai game, tanpa pilihan Lengkung dunia, pilihan tersimpan setelah muat ulang (P1B-46)', async ({
  game: { page },
}) => {
  await page.locator('.settings-button').click();
  await expect(page.getByRole('dialog', { name: 'Pengaturan' })).toBeVisible();
  await page.keyboard.press('KeyA');
  expect(await page.evaluate(() => window.__BB__?.scene())).toBe('Title');
  await expect(page.locator('[data-setting="curve"]')).toHaveCount(0);
  await expect(page.locator('[data-hint="curve"]')).toHaveCount(0);
  await choice(page, 'tier', 'low').click();
  await expect(choice(page, 'tier', 'low')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('bb.graphics'))).toContain('"tier":"low"');
  expect(await page.evaluate(() => localStorage.getItem('bb.graphics'))).not.toContain('curve');
  await page.keyboard.press('Escape');
  await expect(page.locator('.settings-panel')).toHaveCount(0);
  await page.reload();
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  expect(await graphics(page)).toMatchObject({ choice: 'low' });
});

test('simpanan lama yang masih membawa pilihan Lengkung dunia tetap terbaca, pilihan lain tetap (P1B-46)', async ({ game: { page } }) => {
  await page.evaluate(() => {
    localStorage.setItem('bb.graphics', JSON.stringify({ tier: 'balanced', fx: false, curve: 'strong', camera: 'follow' }));
  });
  await page.reload();
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  const now = await graphics(page);
  expect(now).toMatchObject({ choice: 'balanced', fx: false });
  expect(now).not.toHaveProperty('curve');
  expect(now).not.toHaveProperty('bend');
});

test('menu grafis di dunia: tombol tidak menggerakkan pemain, kualitas & efek berlaku langsung', async ({ game: { page } }) => {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox', 'start');
  });
  const before = await page.evaluate(() => window.__BB__?.player());
  await page.locator('.settings-button').click();
  await manual(page);
  await hold(page, ['KeyD'], 0.6);
  const after = await page.evaluate(() => window.__BB__?.player());
  expect(after?.x).toBeCloseTo(before?.x ?? 0, 3);
  await choice(page, 'tier', 'low').click();
  await expect.poll(async () => (await graphics(page))?.tier).toBe('low');
  expect(await page.evaluate(() => document.documentElement.dataset.gfx)).toBe('low');
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.view()))?.ratio, { timeout: 10_000 }).toBeLessThanOrEqual(1);
  await choice(page, 'fx', 'true').click();
  await expect
    .poll(async () => (await page.evaluate(() => window.__BB__?.lighting()))?.passes, { timeout: 20_000 })
    .toEqual(['scene', 'bloom+grade+agx']);
  await choice(page, 'fx', 'false').click();
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.lighting()))?.passes).toEqual([]);
  await page.locator('.settings-close').click();
  await expect(page.locator('.settings-panel')).toHaveCount(0);
});

test('batas FPS: Otomatis mengikuti perangkat, pilihan 30/60 berlaku langsung & tersimpan (P1B-22c1)', async ({ game: { page } }, info) => {
  const auto = info.project.name === 'desktop' ? 0 : 60;
  const target = async () => (await page.evaluate(() => window.__BB__?.pacing()))?.target;
  await page.locator('.settings-button').click();
  await expect(choice(page, 'fps', 'auto')).toHaveAttribute('aria-pressed', 'true');
  expect(await target()).toBe(auto);
  await choice(page, 'fps', '30').click();
  await expect.poll(target).toBe(30);
  expect(await page.evaluate(() => localStorage.getItem('bb.graphics'))).toContain('"fps":30');
  await page.reload();
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  expect(await target()).toBe(30);
  await page.locator('.settings-button').click();
  await choice(page, 'fps', '60').click();
  await expect.poll(target).toBe(60);
  await choice(page, 'fps', 'auto').click();
  await expect.poll(target).toBe(auto);
});

test.describe('di atas layar judul sinematik', () => {
  test.use({ cinematic: true, camera: 'follow' });

  test('snapshot menu pengaturan grafis', async ({ game: { page } }) => {
    await page.locator('.settings-button').click();
    await expect(page.locator('.settings-panel')).toBeVisible();
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot('menu-grafis.png', { mask: [page.locator('.version-badge')], timeout: 90_000 });
  });
});
