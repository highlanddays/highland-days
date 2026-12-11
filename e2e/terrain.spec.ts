import type { Page } from '@playwright/test';
import { manual, step, until } from './clock';
import { buahbatu, expect, spot, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);
const groundAtPlayer = (page: Page) =>
  page.evaluate(() => {
    const p = window.__BB__?.player();
    return p ? (window.__BB__?.ground(p.x, p.y) ?? null) : null;
  });

async function track(page: Page, axis: 'x' | 'y', limit: number) {
  let max = -Infinity;
  let min = Infinity;
  let end = 0;
  await until(
    page,
    async () => {
      const p = await player(page);
      end = (await groundAtPlayer(page)) ?? 0;
      max = Math.max(max, end);
      min = Math.min(min, end);
      return (p?.[axis] ?? 0) > limit;
    },
    8,
  );
  return { max, min, end };
}

test('naik bukit landai lalu turun lagi tanpa tersangkut', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(32.3, 7.5, 'e');
  });
  expect(await groundAtPlayer(page)).toBeLessThan(0.1);
  await page.keyboard.down('KeyD');
  const r = await track(page, 'x', 39.55);
  await page.keyboard.up('KeyD');
  expect(r.max).toBeGreaterThan(1);
  expect(r.end).toBeLessThan(0.1);
  expect((await player(page))?.x).toBeGreaterThan(39.55);
});

test('turun ke lembah dan naik keluar lagi', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(23, 23.6, 's');
  });
  await page.keyboard.down('KeyS');
  const r = await track(page, 'y', 28.6);
  await page.keyboard.up('KeyS');
  expect(r.min).toBeLessThan(-0.5);
  expect(Math.abs(r.end)).toBeLessThan(0.1);
  expect((await player(page))?.y).toBeGreaterThan(28.6);
});

test('pohon di atas bukit berdiri di permukaan lereng', async ({ game: { page } }) => {
  const sunk = await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    return window.__BB__?.ground(36.5, 3.5) ?? 0;
  });
  expect(sunk).toBeGreaterThan(0.05);
});

for (const [area, x, y, facing] of [
  ['sandbox', 31, 14, 'n'],
  ['lembang', 17.5, 16.6, 'n'],
] as const)
  test(`snapshot kontur ${area}`, async ({ game: { page } }) => {
    const p = spot(area, x, y);
    await page.evaluate(
      async ([a, s, px, py, f]) => {
        await window.__BB__?.enterArea(a, s);
        window.__BB__?.placePlayer(px, py, f);
        window.__BB__?.setCamera({ zoom: 1.5, yaw: -0.5 });
        await window.__BB__?.freeze(true);
      },
      [p.area, p.spawn, p.x, p.y, facing] as const,
    );
    await expect(page).toHaveScreenshot(`kontur-${area}.png`);
  });

test('menanjak bukit terasa lebih berat (pemain melambat), di datar normal', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox');
    window.__BB__?.placePlayer(32.3, 7.5, 'e');
  });
  let min = 1;
  await page.keyboard.down('KeyD');
  for (let t = 0; t < 6; t += 0.05) {
    await step(page, 0.05);
    min = Math.min(min, (await page.evaluate(() => window.__BB__?.terrain().climb)) ?? 1);
  }
  await page.keyboard.up('KeyD');
  expect(min).toBeLessThan(0.9);
  await page.evaluate(() => window.__BB__?.placePlayer(32.3, 7.5, 'e'));
  await step(page, 0.1);
  expect((await page.evaluate(() => window.__BB__?.terrain()))?.climb).toBe(1);
});

test('tanah lapang bergelombang alami (tidak datar total), tetap bisa dijalani', async ({ game: { page } }) => {
  const raw = await page.evaluate(
    async ([ox, oz]) => {
      await window.__BB__?.enterArea('bandung', 'buahbatu');
      const out: number[] = [];
      for (let y = 1; y < 33; y += 1.3) for (let x = 1; x < 43; x += 1.7) out.push(window.__BB__?.ground(ox + x, oz + y) ?? 0);
      return out;
    },
    buahbatu(0, 0),
  );
  const mean = raw.reduce((s, h) => s + h, 0) / raw.length;
  const heights = raw.map((h) => h - mean);
  expect(heights.filter((h) => Math.abs(h) > 0.03).length).toBeGreaterThan(15);
  expect(Math.max(...heights.map(Math.abs))).toBeLessThan(0.6);
});
