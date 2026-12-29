import type { Page } from '@playwright/test';
import { manual, step } from './clock';
import { countProps, expect, spot, test } from './fixtures';

const trees = (page: Page) => page.evaluate(() => window.__BB__?.trees() ?? null);

async function nearTree(page: Page) {
  await manual(page);
  await page.evaluate(async () => {
    await window.__BB__?.enterArea('sandbox', 'start');
    window.__BB__?.placePlayer(13.5, 8, 's');
    window.__BB__?.setCamera({ yaw: 0, zoom: 1.7 });
  });
  await step(page, 0.5);
}

const crop = (page: Page) => page.screenshot({ clip: { x: 740, y: 220, width: 220, height: 180 } });

test('pohon & semak realistis dari pembangkit pohon: batang + daun bergoyang, warna per ranting, shader daun utuh', async ({
  game: { page },
}) => {
  await nearTree(page);
  const t = await trees(page);
  expect(t?.props).toBeGreaterThan(5);
  expect(t?.swaying).toBeGreaterThanOrEqual((t?.props ?? 0) * 2);
  expect(t?.leaves).toBeGreaterThanOrEqual(t?.props ?? 0);
  expect(t?.colored).toBe(t?.swaying);
  expect(t?.programs).toEqual(['tree:true:false|sceneFade', 'tree:true:true|sceneFade']);
});

test('pohon bergoyang ditiup angin seiring waktu, dan diam saat waktu berhenti', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'potongan layar memakai bingkai kamera desktop');
  await nearTree(page);
  await page.evaluate(() => window.__BB__?.showGrass(false));
  await step(page, 0);
  const a = await crop(page);
  expect(Buffer.compare(a, await crop(page))).toBe(0);
  await step(page, 0.7);
  expect(Buffer.compare(a, await crop(page))).not.toBe(0);
});

test('pohon jauh memakai LOD lebih sederhana, pohon dekat tetap detail penuh', async ({ game: { page } }) => {
  await nearTree(page);
  const levels = async () => {
    await step(page, 0);
    return (await trees(page))?.lod ?? [];
  };
  await expect.poll(async () => (await levels()).length).toBeGreaterThan(1);
  const far = await levels();
  expect(far[0]).toBeGreaterThan(0);
  expect(far.slice(1).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  await page.evaluate(() => window.__BB__?.setCamera({ zoom: 0.7 }));
  await expect.poll(async () => (await levels())[0]).toBeGreaterThan(far[0] ?? 0);
});

test('bambu & pisang khas Bandung tampil di Lembang dan Buahbatu, ikut angin seperti pohon lain', async ({ game: { page } }) => {
  await manual(page);
  for (const [area, bamboo, banana] of [
    ['lembang', 2, 3],
    ['buahbatu', 2, 3],
  ] as const) {
    const p = spot(area, 0, 0);
    await page.evaluate(
      async ([a, s]) => {
        await window.__BB__?.enterArea(a, s);
      },
      [p.area, p.spawn] as const,
    );
    for (let i = 0; i < 12; i++) await step(page, 0.1);
    await page.evaluate(() => window.__BB__?.settle());
    expect(await countProps(page, 'bamboo', area), area).toBe(bamboo);
    expect(await countProps(page, 'banana', area), area).toBe(banana);
    const t = await trees(page);
    expect(t?.kinds.bamboo, area).toBeGreaterThanOrEqual(bamboo);
    expect(t?.colored).toBe(t?.swaying);
  }
  expect((await page.evaluate(() => window.__BB__?.models()))?.failed).toEqual([]);
});

test('batu berlumut Poly Haven, pot tanah liat berisi tanaman & bunga semak (kepala foto, P1B-07a4b) tampil di Lembang (P1B-07a3b)', async ({
  game: { page },
}) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'lembang'));
  const materials = (await page.evaluate(() => window.__BB__?.materials())) ?? [];
  expect(materials).toContain('pot:clay');
  expect(materials).toContain('flower:photo');
  expect(materials.filter((m) => m.startsWith('flower:#'))).toEqual([]);
  expect(materials.some((m) => m.startsWith('rock_'))).toBe(true);
  await expect.poll(() => countProps(page, 'rock', 'lembang')).toBe(3);
  expect(await countProps(page, 'pot', 'lembang')).toBe(2);
  expect((await page.evaluate(() => window.__BB__?.models()))?.failed).toEqual([]);
});
