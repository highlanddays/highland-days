import type { Page } from '@playwright/test';
import emotes from '../src/content/emotes.json' with { type: 'json' };
import { manual, step } from './clock';
import { expect, test } from './fixtures';

const avatar = (page: Page) => page.evaluate(() => window.__BB__?.avatar() ?? null);
const wheel = (page: Page) => page.locator('.emote-wheel');
const played = async (page: Page) => (await page.evaluate(() => window.__BB__?.audio()))?.played.emote_pop ?? 0;
const length = (id: string) => emotes.emotes.find((e) => e.id === id)?.length ?? 0;

async function stage(page: Page) {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    await window.__BB__?.playerLook('B');
    window.__BB__?.placePlayer(20.5, 17.5, 's');
    window.__BB__?.setCamera({ yaw: 0, zoom: 0.55 });
  });
  await step(page, 0.5);
}

async function tapSelf(page: Page, touch: boolean) {
  const at = await page.evaluate(() => window.__BB__?.playerScreen() ?? null);
  expect(at).not.toBeNull();
  if (!at) return;
  if (touch) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
  await step(page, 0.05);
}

test('roda emote: F lalu angka memainkan emote dengan wajah & suara, selesai sendiri (P1B-08c2)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'keyboard');
  await stage(page);
  await page.keyboard.press('KeyF');
  await step(page, 0.05);
  await expect(wheel(page).locator('.emote-choice')).toHaveText(['Melambai1', 'Mengangguk2', 'Menggeleng3']);
  const before = await played(page);
  await page.keyboard.press('Digit1');
  await step(page, 0.8);
  await expect(wheel(page)).toHaveCount(0);
  const waving = await avatar(page);
  expect(waving).toMatchObject({ emote: 'wave', anim: 'idle' });
  expect(waving?.face.mood).toBe('smile');
  expect(waving?.arm).toBeLessThan(0.5);
  await page.waitForFunction((n) => (window.__BB__?.audio().played.emote_pop ?? 0) > n, before);
  await step(page, length('wave'));
  expect(await avatar(page)).toMatchObject({ emote: null });

  await page.keyboard.press('KeyF');
  await step(page, 0.05);
  await page.keyboard.press('Digit2');
  await step(page, 0.3);
  expect((await avatar(page))?.emote).toBe('nod');
  await page.keyboard.down('KeyD');
  await step(page, 0.2);
  await page.keyboard.up('KeyD');
  expect(await avatar(page)).toMatchObject({ emote: null, anim: 'walk' });
});

test('ketuk/klik karakter sendiri membuka roda emote, pilihan bisa diketuk (P1B-08c2)', async ({ game: { page } }, info) => {
  const touch = info.project.name !== 'desktop';
  await stage(page);
  await tapSelf(page, touch);
  await expect(wheel(page)).toBeVisible();
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('emote-roda.png');
  await page.evaluate(() => window.__BB__?.freeze(false));
  if (touch) await wheel(page).locator('.emote-shake').tap();
  else await wheel(page).locator('.emote-shake').click();
  await step(page, 0.4);
  await expect(wheel(page)).toHaveCount(0);
  expect((await avatar(page))?.emote).toBe('shake');
  await step(page, length('shake'));
  await tapSelf(page, touch);
  await expect(wheel(page)).toBeVisible();
  await tapSelf(page, touch);
  await expect(wheel(page)).toHaveCount(0);
});

test('snapshot melambai (P1B-08c2)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'pose cukup di desktop');
  await stage(page);
  await page.keyboard.press('KeyF');
  await step(page, 0.05);
  await page.keyboard.press('Digit1');
  await step(page, 0.9);
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('emote-melambai.png');
});
