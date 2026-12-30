import { RENDER_BUDGET } from '../src/config/graphics';
import { hold, manual } from './clock';
import { expect, pulau, test } from './fixtures';

const [OX] = pulau(0, 0);

test('warung tenda di simpang Buahbatu: gerobak & meja menghalangi, bagian depan tenda terbuka (P1B-25b2c)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, y, 'w');
    },
    pulau(197, 204.5),
  );
  const kinds = await page.evaluate(() => window.__BB__?.trees().kinds ?? {});
  expect(kinds.warung_tenda).toBeGreaterThan(0);
  await hold(page, ['KeyA'], 4);
  const p = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(p?.x).toBeGreaterThan(OX + 193.6);
  expect(p?.x).toBeLessThan(OX + 194.6);
});

test('gerobak dagang memakai model 3D realistis bertulisan menu, bukan rakitan kotak (P1B-35b)', async ({ game: { page } }) => {
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, y, 'w');
    },
    pulau(197, 204.5),
  );
  const { carts } = (await page.evaluate(() => window.__BB__?.trees())) ?? { carts: null };
  expect(carts?.total).toBeGreaterThan(0);
  expect(carts?.bodies).toBeGreaterThan(0);
  expect(carts?.menus).toBeGreaterThan(0);
});

test('anggaran render di pantai dekat warung tenda tetap dalam batas HP (P1B-25b2c)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung');
      window.__BB__?.placePlayer(x, y, 'n');
      window.__BB__?.setCamera({ yaw: 0, zoom: 1.6 });
    },
    pulau(203, 284),
  );
  await page.waitForTimeout(500);
  const stats = await page.evaluate(() => window.__BB__?.renderStats());
  expect(stats?.calls).toBeLessThanOrEqual(RENDER_BUDGET.calls);
  expect(stats?.triangles).toBeLessThanOrEqual(RENDER_BUDGET.triangles);
});

for (const [name, x, y, hour, yaw, zoom] of [
  ['warung-tenda-simpang', 196.5, 207, 10, 1.2, 1.4],
  ['warung-tenda-pantai-malam', 204, 284.5, 20, 0.3, 1.3],
  ['gerobak-batagor-buahbatu', 220.2, 214.3, 10, -0.5, 0.32],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py, h, cy, cz]) => {
        const api = window.__BB__;
        await api?.enterArea('bandung');
        api?.setWorldTime(api.worldTimeAt(2, h, 0));
        api?.placePlayer(px, py, 'n');
        api?.setCamera({ yaw: cy, zoom: cz });
      },
      [...pulau(x, y), hour, yaw, zoom] as const,
    );
    await page.evaluate(() => window.__BB__?.freeze(true));
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
