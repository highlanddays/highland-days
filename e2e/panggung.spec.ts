import { RENDER_BUDGET } from '../src/config/graphics';
import { hold, manual } from './clock';
import { di, expect, pulau, test } from './fixtures';

const [OX, OZ] = di('dago', 0, 0);
const ROW = { z: OZ + 123, front: OZ + 123 + (4.4 + 1.4) / 2 } as const;

test('rumah panggung di kaki bukit timur: badan & tangga menghalangi, halaman tanah bisa dilalui (P1B-25b2a)', async ({
  game: { page },
}) => {
  await manual(page);
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, y, 'n');
      await window.__BB__?.settle();
    },
    pulau(247.2, 128),
  );
  const kinds = await page.evaluate(() => window.__BB__?.trees().kinds ?? {});
  expect(kinds.rumah_panggung).toBeGreaterThan(0);
  await hold(page, ['KeyW'], 2);
  const p = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(p?.y).toBeGreaterThan(ROW.front);
  await page.evaluate(([x, y]) => window.__BB__?.placePlayer(x, y, 'e'), pulau(241, 128));
  await hold(page, ['KeyD'], 9);
  const q = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(q?.x).toBeGreaterThan(OX + 250);
});

test('anggaran render di depan deretan rumah panggung tetap dalam batas HP (P1B-25b2a)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, y, 'n');
      window.__BB__?.setCamera({ yaw: 0, zoom: 1.6 });
      await window.__BB__?.settle();
    },
    pulau(254, 130),
  );
  await page.waitForTimeout(500);
  const stats = await page.evaluate(() => window.__BB__?.renderStats());
  expect(stats?.calls).toBeLessThanOrEqual(RENDER_BUDGET.calls);
  expect(stats?.triangles).toBeLessThanOrEqual(RENDER_BUDGET.triangles);
});

for (const [name, x, y, hour, yaw, zoom] of [
  ['rumah-panggung-deret', 250.2, 127, 10, -0.5, 2.6],
  ['rumah-panggung-sore', 257, 129.5, 17, 0.9, 1.8],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, h, cy, cz]) => {
        const api = window.__BB__;
        await api?.enterArea('bandung');
        api?.setWorldTime(api.worldTimeAt(2, h, 0));
        api?.placePlayer(px, py, 'n');
        api?.setCamera({ yaw: cy, zoom: cz });
        await api?.settle();
      },
      [...di('dago', x, y), hour, yaw, zoom] as const,
    );
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
