import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const needs = (page: Page) => page.evaluate(() => window.__BB__?.getState().players.A.needs ?? null);
const pitch = (page: Page) => page.evaluate(() => window.__BB__?.water().pitch ?? 0);
const promptText = (page: Page) => page.evaluate(() => window.__BB__?.prompt()?.text ?? null);

async function worldDays(page: Page) {
  const day = (await page.evaluate(() => window.__BB__?.getState().world.lastTickDay ?? 0)) + 3;
  return (hour: number, minute = 0, offset = 0) =>
    page.evaluate(
      ([d, h, m]) => {
        const api = window.__BB__;
        return api?.setWorldTime(api.worldTimeAt(d, h, m)) ?? null;
      },
      [day + offset, hour, minute] as const,
    );
}

async function besideBed(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('rumah_pemain', 'kamar');
    window.__BB__?.placePlayer(2.7, 2.4, 'w');
  });
}

test('tidur di kasur memulihkan energi tanpa lompat waktu, Ngantuk setelah 24:00, bangun saat bergerak (P2-04b)', async ({
  game: { page },
}) => {
  await besideBed(page);
  const at = await worldDays(page);
  await at(12, 0, -1);
  const hud = page.getByTestId('energy-hud');
  const status = page.getByTestId('energy-status');
  await expect(hud).toHaveAttribute('aria-valuenow', '100');
  await expect(status).toHaveCount(0);

  for (let minute = 0; minute <= 5 * 60; minute += 30) await at(Math.floor(minute / 60), minute % 60);
  expect((await needs(page))?.energy).toBeCloseTo(50);
  await expect(hud).toHaveAttribute('aria-valuenow', '50');
  await expect(status).toHaveText('Ngantuk');

  await expect.poll(() => promptText(page)).toBe('prompt.sleep');
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await needs(page))?.sleeping).toBe(true);
  await expect(status).toHaveText('Tidur… Zzz');
  await expect.poll(() => promptText(page)).toBe('prompt.wake');
  expect(await page.evaluate(() => window.__BB__?.player())).toMatchObject({ x: 1.65, area: 'rumah_pemain' });
  await expect.poll(() => pitch(page)).toBeLessThan(-1.4);

  const clock = await at(5, 20);
  expect(clock?.minute).toBe(5 * 60 + 20);
  expect((await needs(page))?.energy).toBeCloseTo(70);
  await expect(hud).toHaveAttribute('aria-valuenow', '70');

  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await needs(page))?.sleeping).toBe(false);
  await page.keyboard.up('KeyD');
  expect((await page.evaluate(() => window.__BB__?.player()))?.x).toBeGreaterThan(2.5);
  await expect.poll(() => pitch(page)).toBeGreaterThan(-0.05);
  await expect(status).toHaveText('Ngantuk');
});

test('snapshot tidur di kasur & bar energi', async ({ game: { page } }) => {
  await besideBed(page);
  await page.evaluate(() => {
    const api = window.__BB__;
    api?.setWorldTime(api.worldTimeAt(2, 22));
  });
  await page.keyboard.press('KeyE');
  await expect.poll(() => pitch(page)).toBeLessThan(-1.55);
  await page.evaluate(async () => {
    await window.__BB__?.freeze(true);
  });
  await expect(page.getByTestId('energy-hud')).toHaveScreenshot('hud-energi-tidur.png');
  await expect(page).toHaveScreenshot('tidur-di-kasur.png');
});
