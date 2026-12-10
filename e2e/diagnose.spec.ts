import { expect, test } from './fixtures';

test('?diag=1 menampilkan tabel diagnosa layar hitam di dunia (P1B-19)', async ({ game: { page } }) => {
  test.setTimeout(240_000);
  await page.goto('/?cinematic=0&diag=1&hour=21.2');
  await page.waitForFunction(() => window.__BB__ !== undefined);
  await page.evaluate(() => window.__BB__?.ready());
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  const diag = page.getByTestId('diag');
  await expect(diag).toBeVisible({ timeout: 180_000 });
  const text = (await diag.textContent()) ?? '';
  expect(text).toContain('GPU:');
  for (const name of [
    'normal',
    'tanpa efek',
    'tanpa tonemap',
    'tanpa pantulan',
    'tanpa langit',
    'tanpa kabut',
    'tanpa bayangan',
    'tanpa air',
  ])
    expect(text).toMatch(new RegExp(`${name}\\s+terang\\s+\\d+\\.\\d\\s+hitam\\s+\\d+%`));
  expect(text).not.toMatch(/terang\s+0\.0\s+hitam\s+100%/);
});
