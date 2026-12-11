import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

async function fromToday(page: Page) {
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox', 'depan_rumah');
  });
  const today = await page.evaluate(() => window.__BB__?.getState().world.lastTickDay ?? 0);
  return {
    today,
    jump: (dayIndex: number, hour: number) =>
      page.evaluate(
        ([d, h]) => {
          const api = window.__BB__;
          api?.setWorldTime(api.worldTimeAt(d + 1, h));
        },
        [dayIndex, hour] as const,
      ),
  };
}

const card = (page: Page) => page.getByTestId('day-summary');

test('ringkasan hari muncul saat 06:00, bisa ditutup, merangkum hari yang terlewat & musim baru (P2-04c)', async ({ game: { page } }) => {
  const start = await fromToday(page);
  const { jump } = start;
  let today = start.today;
  await expect(card(page)).toHaveCount(0);
  if ((today + 1) % 28 === 0) {
    await jump(today + 1, 6);
    await card(page).getByRole('button', { name: 'Tutup ringkasan hari' }).click();
    today += 1;
  }
  await jump(today + 1, 5);
  await expect(card(page)).toHaveCount(0);
  await jump(today + 1, 6);
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toContainText('Hari Baru');
  await expect(card(page)).toContainText('Wilujeng enjing');
  await card(page).getByRole('button', { name: 'Tutup ringkasan hari' }).click();
  await expect(card(page)).toHaveCount(0);

  await jump(today + 11, 9);
  await expect(card(page)).toContainText('Selama kamu pergi, 10 hari berlalu.');

  const nextSeason = (Math.floor((today + 11) / 28) + 1) * 28;
  await jump(nextSeason, 7);
  await expect(card(page).locator('li').last()).toContainText(/^Musim (Panas|Gugur|Dingin) dimulai!$|^Wilujeng Tahun \d+!/);
});

test('ringkasan hari hilang sendiri setelah beberapa detik', async ({ game: { page } }) => {
  const { today, jump } = await fromToday(page);
  await jump(today + 1, 6);
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toHaveCount(0, { timeout: 15_000 });
});

test('snapshot kartu ringkasan hari', async ({ game: { page } }) => {
  const { today, jump } = await fromToday(page);
  let base = today;
  if (base % 28 > 22) {
    base = (Math.floor(base / 28) + 1) * 28;
    await jump(base, 6);
    await card(page).getByRole('button').click();
  }
  await jump(base + 4, 6);
  await expect(card(page)).toContainText('4 hari berlalu');
  await page.evaluate(async () => {
    await window.__BB__?.freeze(true);
  });
  await expect(card(page)).toHaveScreenshot('kartu-ringkasan-hari.png', { mask: [card(page).locator('.day-summary-date')] });
});
