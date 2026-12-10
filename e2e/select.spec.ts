import { expect, test } from './fixtures';

test('tulisan UI game tidak bisa diseleksi (P1B-20)', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  await page.keyboard.press('Control+A');
  expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('');
  const style = await page.evaluate(() => {
    const s = getComputedStyle(document.body);
    return { select: s.userSelect || s.getPropertyValue('-webkit-user-select'), tap: s.getPropertyValue('-webkit-tap-highlight-color') };
  });
  expect(style.select).toBe('none');
  const clock = page.locator('.clock-hud').first();
  const box = await clock.boundingBox();
  if (box) {
    await page.mouse.move(box.x + 4, box.y + 4);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 4, box.y + box.height - 4);
    await page.mouse.up();
  }
  expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('');
});
