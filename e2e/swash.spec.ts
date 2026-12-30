import type { Page } from '@playwright/test';
import { manual, step } from './clock';
import { expect, pulau, test } from './fixtures';
import { SURF, SWASH } from '../src/config/world';
import { swashAt, swashClock, valueNoise, waveOf } from '../src/world/water/swash';

const [SX, SZ] = pulau(196, 287);
const SPOT = { x: SX, z: SZ } as const;
const DZ = SZ - 287;

async function goBeach(page: Page): Promise<number> {
  await page.evaluate(
    async ([x, y]) => {
      await window.__BB__?.enterArea('bandung', 'start');
      window.__BB__?.placePlayer(x, y, 's');
      window.__BB__?.setCamera({ zoom: 1, yaw: 0 });
    },
    pulau(196, 284.6),
  );
  await manual(page);
  for (let i = 0; i < 12; i++) await step(page, 0.1);
  return (await page.evaluate(() => window.__BB__?.worldTimeAt(1, 9))) ?? 0;
}

async function at(page: Page, nowMs: number) {
  await page.evaluate((ms) => window.__BB__?.setWorldTime(ms), nowMs);
  await step(page, 0.05);
  return page.evaluate(([x, z]) => window.__BB__?.swash(x, z), [SPOT.x, SPOT.z] as const);
}

function phases(base: number, distance: number) {
  const level = (o: number) => swashAt(swashClock(base + o * 1000), SPOT.x, SPOT.z, distance);
  for (let o = 0; o < 600; o += 0.05) {
    const s = level(o);
    if (!s.rising || s.level < distance * 0.45 || s.level > distance * 0.6) continue;
    let peak = o;
    while (level(peak + 0.05).level >= level(peak).level) peak += 0.05;
    if (level(peak).level < distance + 0.7) continue;
    return { rise: o, peak, back: peak + 3 };
  }
  throw new Error('tidak ada ombak yang melewati titik uji');
}

test.describe('sapuan ombak & pasir basah di pantai laut (P1B-23a)', () => {
  test('sapuan mengikuti jam dunia: naik menutup pasir lalu surut meninggalkan pasir basah', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    const base = await goBeach(page);
    const first = await at(page, base);
    expect(first?.field.cols).toBeGreaterThan(100);
    expect(first?.distance).toBeGreaterThan(0.5);
    expect(first?.distance).toBeLessThan(2);
    const distance = first?.distance ?? 1;
    const t = phases(base, distance);
    const rise = await at(page, base + t.rise * 1000);
    expect(rise?.time).toBeCloseTo(swashClock(base + t.rise * 1000), 2);
    expect(rise?.rising).toBe(true);
    expect(rise?.film).toBe(0);
    const peak = await at(page, base + t.peak * 1000);
    expect(peak?.film).toBeGreaterThan(0.9);
    expect(peak?.level).toBeGreaterThan(distance);
    const back = await at(page, base + t.back * 1000);
    expect(back?.rising).toBe(false);
    expect(back?.level ?? 0).toBeLessThan(peak?.level ?? 0);
    expect(back?.wet).toBeGreaterThan(0.3);
    const far = await page.evaluate(([x, z]) => window.__BB__?.swash(x, z), pulau(150, 200));
    expect(far?.wet).toBe(0);
    expect(far?.film).toBe(0);
  });

  test('snapshot berurutan: ombak naik, puncak, surut', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    const base = await goBeach(page);
    const distance = (await at(page, base))?.distance ?? 1;
    const t = phases(base, distance);
    for (const [name, o] of [
      ['sapuan-naik', t.rise],
      ['sapuan-puncak', t.peak],
      ['sapuan-surut', t.back],
    ] as const) {
      await at(page, base + o * 1000);
      await page.evaluate(() => window.__BB__?.freeze(true));
      await expect(page).toHaveScreenshot(`${name}.png`);
      await page.evaluate(() => window.__BB__?.freeze(false));
    }
  });

  test('waktu frame di pantai tidak naik berarti karena sapuan', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    await goBeach(page);
    await page.evaluate(() => window.__BB__?.settle());
    const measure = async (on: boolean) => {
      await page.evaluate((v) => window.__BB__?.setSwash(v), on);
      let total = 0;
      for (let i = 0; i < 3; i++) total += (await page.evaluate(() => window.__BB__?.frameTime(5))) ?? 0;
      return total / 3;
    };
    await measure(true);
    const off = await measure(false);
    const on = await measure(true);
    test.info().annotations.push({ type: 'waktu frame pantai (ms)', description: JSON.stringify({ tanpa: off, dengan: on }) });
    expect(on).toBeGreaterThan(0);
    expect(on).toBeLessThanOrEqual(off * 1.2 + 3);
  });
});

const [SEA_X, SEA_Z] = pulau(196, 291);
const SEA = { x: SEA_X, z: SEA_Z } as const;

function surfPhases(base: number) {
  const clock0 = swashClock(base);
  const along = valueNoise(SEA.x / SWASH.spread, SEA.z / SWASH.spread);
  const mean = (SWASH.reach[0] + SWASH.reach[1]) / 2;
  for (let k = Math.ceil((clock0 + 20) / SWASH.period); ; k++) {
    const w = waveOf(k, along);
    if (w.reach < mean || w.reach > SWASH.reach[1]) continue;
    const when = (sc: number) => (w.start - sc / SURF.speed + along * SWASH.lag - clock0) * 1000;
    return { when, start: w.start };
  }
}

test.describe('gelombang bergulung pecah berbuih (P1B-23b)', () => {
  test('puncak ombak datang makin tinggi, pecah berbuih dekat pantai, lalu menyapu pasir', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    const base = await goBeach(page);
    const probe = async (ms: number, x: number, z: number) => {
      await page.evaluate((t) => window.__BB__?.setWorldTime(t), base + ms);
      await step(page, 0.05);
      return page.evaluate(([px, pz]) => window.__BB__?.swash(px, pz), [x, z] as const);
    };
    const first = await probe(0, SEA.x, SEA.z);
    const s = -(first?.distance ?? 0);
    expect(s).toBeGreaterThan(SURF.breakAt);
    expect(s).toBeLessThan(SURF.range / 2);
    const { when } = surfPhases(base);
    const early = await probe(when(s + 4), SEA.x, SEA.z);
    const crest = await probe(when(s), SEA.x, SEA.z);
    expect(early?.surf?.height ?? 1).toBeLessThan(0.05);
    expect(crest?.surf?.height ?? 0).toBeGreaterThan(0.1);
    expect(crest?.surf?.height ?? 0).toBeGreaterThan((early?.surf?.height ?? 0) * 3);
    let foam = 0;
    for (const z of [288.6, 289.2, 289.8, 290.4].map((v) => v + DZ))
      foam = Math.max(foam, (await probe(when(0.6), SEA.x, z))?.surf?.foam ?? 0);
    expect(foam).toBeGreaterThan(0.4);
    let film = 0;
    for (const z of [286.8, 287.2, 287.6, 288].map((v) => v + DZ)) {
      const sand = await probe(when(-SURF.speed * 1.2), SPOT.x, z);
      if ((sand?.distance ?? 0) > 0) film = Math.max(film, sand?.film ?? 0);
    }
    expect(film).toBeGreaterThan(0.5);
  });

  test('snapshot berurutan: ombak datang, pecah, menyapu', async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'cukup sekali, pulau berat untuk GPU perangkat lunak');
    test.setTimeout(240_000);
    const base = await goBeach(page);
    await page.evaluate(
      ([x, y]) => {
        window.__BB__?.placePlayer(x, y, 's');
        window.__BB__?.setCamera({ zoom: 1.3, yaw: 0 });
      },
      pulau(196, 285.5),
    );
    for (let i = 0; i < 6; i++) await step(page, 0.1);
    await page.evaluate(() => window.__BB__?.settle());
    const { when } = surfPhases(base);
    for (const [name, sc] of [
      ['ombak-datang', 3.5],
      ['ombak-pecah', 1.2],
      ['ombak-menyapu', -1],
    ] as const) {
      await page.evaluate((t) => window.__BB__?.setWorldTime(t), base + when(sc));
      await step(page, 0.05);
      await page.evaluate(() => window.__BB__?.freeze(true));
      await expect(page).toHaveScreenshot(`${name}.png`);
      await page.evaluate(() => window.__BB__?.freeze(false));
    }
  });
});
