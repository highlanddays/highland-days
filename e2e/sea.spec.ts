import { manual, step } from './clock';
import { expect, pulau, test } from './fixtures';

test.describe('laut sebagai batas pulau (P1B-09c1)', () => {
  test('berenang ke laut lepas: tertahan di batas laut (bukan tepi peta) & diberi tahu untuk balik', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    await manual(page);
    await page.evaluate(
      async ([x, y]) => {
        await window.__BB__?.enterArea('bandung', 'start');
        window.__BB__?.placePlayer(x, y, 's');
        window.__BB__?.setCamera({ yaw: 0 });
      },
      pulau(176, 292),
    );
    await page.keyboard.down('KeyS');
    let last = 0;
    const warn = page.getByText('Ombaknya makin gede, balik ke pantai yuk!');
    for (let i = 0; i < 96 && !(await warn.isVisible()); i++) {
      await step(page, 0.25);
      last = (await page.evaluate(() => window.__BB__?.player()?.y)) ?? 0;
    }
    for (let i = 0; i < 4; i++) {
      await step(page, 0.25);
      last = (await page.evaluate(() => window.__BB__?.player()?.y)) ?? 0;
    }
    await expect(warn).toBeVisible();
    await page.keyboard.up('KeyS');
    const p = await page.evaluate(() => window.__BB__?.player());
    expect(p?.anim).toMatch(/swim|tread/);
    expect(last).toBeGreaterThan(pulau(176, 298)[1]);
    expect(last).toBeLessThan(pulau(176, 312)[1]);
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 12; i++) await step(page, 0.25);
    await page.keyboard.up('KeyW');
    expect((await page.evaluate(() => window.__BB__?.player()?.y)) ?? 0).toBeLessThan(last - 2);
  });

  for (const [name, x, y, zoom] of [
    ['laut-pantai-ombak', ...pulau(208, 282), 1],
    ['laut-cakrawala', ...pulau(160, 314), 1.7],
    ['laut-pantai-bukit', 560, 1895, 1],
  ] as const)
    test(`snapshot ${name}`, async ({ game: { page } }, info) => {
      test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
      test.setTimeout(240_000);
      await page.evaluate(
        async ([px, py, cz]) => {
          await window.__BB__?.enterArea('bandung', 'start');
          window.__BB__?.placePlayer(px, py, 's');
          window.__BB__?.setCamera({ zoom: cz, yaw: 0 });
        },
        [x, y, zoom] as const,
      );
      await manual(page);
      for (let i = 0; i < 12; i++) await step(page, 0.1);
      await page.evaluate(() => window.__BB__?.freeze(true));
      await expect(page).toHaveScreenshot(`${name}.png`);
    });
});
