import type { Page } from '@playwright/test';
import { expect, pulau, test } from './fixtures';

const front = async (page: Page, hour: number) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await page.evaluate(
    ([h, x, y]) => {
      const api = window.__BB__;
      api?.setWorldTime(api.worldTimeAt(2, h, 0));
      api?.placePlayer(x, y, 's');
      api?.setCamera({ yaw: 0, zoom: 1.7 });
    },
    [hour, ...pulau(220, 226.3)] as const,
  );
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.glow()))?.hour).toBeCloseTo(hour, 1);
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.stream()))?.pending).toBe(0);
  await page.evaluate(() => window.__BB__?.freeze(true));
};

test('snapshot depan rumah siang: jendela & daun jendela tidak menabrak pintu (P1B-13)', async ({ game: { page } }) => {
  await front(page, 12);
  await expect(page).toHaveScreenshot('depan-rumah-siang.png');
});

test('snapshot depan rumah malam: kaca menyala tanpa belang (P1B-13)', async ({ game: { page } }) => {
  await front(page, 21);
  await expect(page).toHaveScreenshot('depan-rumah-malam.png');
});
