import type { Page } from '@playwright/test';
import { manual, step, until } from './clock';
import { expect, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

async function pier(page: Page) {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'pantai'));
  const b = (await page.evaluate(() => window.__BB__?.bridges() ?? [])).find((x) => x.style === 'pier');
  if (!b) throw new Error('dermaga Pantai tidak ditemukan');
  return b;
}

test('dermaga Pantai bisa dijalani dari pasir sampai ujung tanpa tercebur, ujungnya berpagar (P1B-18a)', async ({ game: { page } }) => {
  await manual(page);
  const b = await pier(page);
  const ux = Math.cos(b.angle);
  const uy = Math.sin(b.angle);
  expect(Math.abs(uy)).toBeGreaterThan(Math.abs(ux));
  const start = b.length / 2 + 0.8;
  await page.evaluate(
    ([x, y]) => {
      window.__BB__?.setCamera({ yaw: 0 });
      window.__BB__?.placePlayer(x, y, 's');
    },
    [b.cx - ux * start, b.cy - uy * start] as const,
  );
  const along = async () => {
    const p = await player(page);
    return ((p?.x ?? 0) - b.cx) * ux + ((p?.y ?? 0) - b.cy) * uy;
  };
  let wet = false;
  let far = -Infinity;
  await page.keyboard.down('KeyS');
  await until(
    page,
    async () => {
      wet ||= (await page.evaluate(() => window.__BB__?.water()))?.inWater === true;
      far = Math.max(far, await along());
      return false;
    },
    7,
  );
  await page.keyboard.up('KeyS');
  expect(wet).toBe(false);
  expect(far).toBeGreaterThan(b.length / 2 - 1);
  expect(far).toBeLessThan(b.length / 2);
  const p = await player(page);
  const deck = await page.evaluate(([x, y]) => window.__BB__?.ground(x, y) ?? null, [p?.x ?? 0, p?.y ?? 0] as const);
  const sea = await page.evaluate(([x, y]) => window.__BB__?.ground(x, y) ?? null, [
    b.cx + ux * (b.length / 2 + 1),
    b.cy + uy * (b.length / 2 + 1),
  ] as const);
  expect(deck).toBeGreaterThan((sea ?? 0) + 0.5);
});

test('dermaga dirakit dari kayu lapuk, tali, tiang tambat & pelampung, tetap ringan (P1B-18a)', async ({ game: { page } }) => {
  await pier(page);
  const parts = await page.evaluate(() => window.__BB__?.bridgeParts('pier'));
  expect(parts?.materials.sort()).toEqual(['bridge:paint', 'bridge:timber']);
  expect(parts?.meshes).toBe(3);
  expect(parts?.shadowless).toBe(3);
  expect(parts?.shadow?.meshes).toBe(1);
  const perMeter = (parts?.triangles ?? 0) / (parts?.length ?? 1);
  expect(perMeter).toBeGreaterThan(150);
  expect(perMeter).toBeLessThan(700);
});

test('dua perahu kayu tertambat di sisi dermaga, mengapung & bergoyang mengikuti jam air (P1B-18b)', async ({ game: { page } }) => {
  await manual(page);
  const b = await pier(page);
  await page.evaluate(
    async ([x, y]) => {
      window.__BB__?.placePlayer(x, y, 's');
      await window.__BB__?.settle();
    },
    [b.cx, b.cy] as const,
  );
  const first = await page.evaluate(() => window.__BB__?.boats() ?? []);
  expect(first.map((x) => x.style).sort()).toEqual(['fishing', 'row']);
  for (const boat of first) {
    expect(boat.dynamic).toBe(true);
    expect(Math.hypot(boat.x - b.cx, boat.z - b.cy)).toBeLessThan(b.length);
    expect(boat.y).toBeLessThan(boat.water);
    expect(boat.y).toBeGreaterThan(boat.water - 0.4);
    expect(boat.length).toBeGreaterThan(3);
    expect(boat.length).toBeLessThan(5);
    expect(boat.height).toBeLessThan(1.3);
  }
  await step(page, 1.5);
  const later = await page.evaluate(() => window.__BB__?.boats() ?? []);
  const moved = later.some((x, i) => Math.abs(x.y - (first[i]?.y ?? 0)) > 0.002 || Math.abs(x.roll - (first[i]?.roll ?? 0)) > 0.002);
  expect(moved).toBe(true);
  for (const boat of later) expect(Math.abs(boat.roll)).toBeLessThan(0.05);
});

test('snapshot dermaga-pantai', async ({ game: { page } }) => {
  test.setTimeout(120_000);
  const b = await pier(page);
  await page.evaluate(
    async ([x, y]) => {
      window.__BB__?.placePlayer(x, y, 's');
      window.__BB__?.setCamera({ yaw: 2.2, zoom: 0.9 });
      await window.__BB__?.settle();
      await window.__BB__?.freeze(true);
    },
    [b.cx, b.cy] as const,
  );
  await expect(page).toHaveScreenshot('dermaga-pantai.png');
});
