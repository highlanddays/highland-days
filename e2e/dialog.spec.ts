import type { Page } from '@playwright/test';
import { hold, manual, until } from './clock';
import { expect, lembang, test } from './fixtures';

const dialog = (page: Page) => page.evaluate(() => window.__BB__?.dialog() ?? null);
const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);
const box = (page: Page) => page.locator('.dialog-box');
const face = (page: Page) => page.evaluate(() => window.__BB__?.avatar()?.face ?? null);

const game = async (page: Page, check: () => Promise<boolean>, seconds = 3) => {
  expect(await until(page, check, seconds, 0.1)).toBe(true);
};

async function untilChoices(page: Page, advance: () => Promise<void>) {
  const choices = box(page).locator('.dialog-choices li');
  const next = box(page).locator('.dialog-next');
  for (let i = 0; i < 12; i++) {
    await game(page, async () => (await next.count()) > 0 || (await choices.count()) > 0, 15);
    if ((await choices.count()) > 0) break;
    await advance();
    await game(page, async () => (await next.count()) === 0);
  }
  await expect(choices).toHaveCount(3);
}

async function openBoard(page: Page) {
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung', 'lembang');
      window.__BB__?.placePlayer(x, y, 'n');
    },
    lembang(13.5, 22.3),
  );
  await expect.poll(async () => (await page.evaluate(() => window.__BB__?.prompt()))?.text).toBe('prompt.read');
  await page.keyboard.press('KeyE');
  await expect(box(page)).toBeVisible();
}

test('baca papan: teks mengetik, E mempercepat & lanjut, pilihan, dialog lanjutan, log', async ({ game: { page } }) => {
  await openBoard(page);
  await manual(page);
  await expect(box(page).locator('.dialog-name')).toHaveText('Papan Pengumuman');
  await expect(page.locator('.interact-prompt')).toHaveCount(0);
  const text = box(page).locator('.dialog-text');
  const typed: number[] = [];
  const done = await until(
    page,
    async () => {
      const now = (await text.textContent()) ?? '';
      typed.push(now.length);
      return now.includes('asal dirawat ya!');
    },
    15,
    0.1,
  );
  expect(done).toBe(true);
  const full = Math.max(...typed);
  const partial = new Set(typed.filter((n) => n > 0 && n < full));
  expect(partial.size).toBeGreaterThan(3);

  await page.keyboard.press('KeyE');
  await game(page, async () => ((await dialog(page))?.line ?? 0) > 0 || ((await text.textContent()) ?? '').includes('asal dirawat ya!'));
  await untilChoices(page, () => page.keyboard.press('KeyE'));
  const choices = box(page).locator('.dialog-choices li');
  const selected = (n: number) => async () => ((await choices.nth(n).getAttribute('class')) ?? '').includes('selected');
  await game(page, selected(0));
  await page.keyboard.press('ArrowDown');
  await game(page, selected(1));
  expect(await face(page)).toMatchObject({ mood: 'neutral', talking: false });
  await page.keyboard.press('Digit1');
  await game(page, async () => (await dialog(page))?.dialogId === 'board_kebun_warga_siap');
  expect(await face(page)).toMatchObject({ mood: 'smile', talking: true, mouth: 1 });
  await game(page, async () => (await face(page))?.close === 1);
  await game(page, async () => ((await text.textContent()) ?? '').includes('Hatur nuhun, Kamu! Kebunnya pasti makin subur.'), 15);
  await page.keyboard.press('KeyE');
  await game(page, async () => (await box(page).count()) === 0 && (await dialog(page))?.open === false);
  await game(page, async () => (await face(page))?.mouth === 0);
  expect(await face(page)).toMatchObject({ mood: 'neutral', talking: false });

  await page.keyboard.press('KeyL');
  const log = page.locator('.dialog-log');
  await game(page, async () => (await log.count()) > 0);
  await expect(log).toContainText('Kamu: Siap, nanti aku bantu siram!');
  await expect(log).toContainText('Papan Pengumuman: KEBUN WARGA LEMBANG');
  await page.keyboard.press('KeyL');
  await game(page, async () => (await log.count()) === 0);
});

test('selama dialog pemain diam; klik kotak dialog melanjutkan; pilihan bisa diklik', async ({ game: { page } }) => {
  await openBoard(page);
  const before = await player(page);
  await manual(page);
  await hold(page, ['KeyD'], 0.4);
  expect((await player(page))?.x).toBe(before?.x);
  await untilChoices(page, () => box(page).click({ position: { x: 12, y: 12 } }));
  await box(page).locator('.dialog-choices li').nth(2).click();
  await game(page, async () => (await box(page).count()) === 0);
});

test('snapshot kotak dialog dengan pilihan', async ({ game: { page } }) => {
  test.setTimeout(120_000);
  await openBoard(page);
  await manual(page);
  await untilChoices(page, () => page.keyboard.press('KeyE'));
  await page.evaluate(() => window.__BB__?.manualTime(false));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('dialog-pilihan.png', { timeout: 60_000 });
});
