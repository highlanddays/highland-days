import { describe, expect, it } from 'vitest';
import { blank, type Rgba } from '../scripts/lib/image';
import { FLOWER_ENTRIES } from '../scripts/textures/flower-entries';
import { DARK, HOLE, flowerAtlas, hsl, keyMask, maskBounds, recolorPixel, rgb } from '../scripts/textures/flowers';
import { FLOWERS } from '../src/config/world';

const paint = (image: Rgba, x: number, y: number, c: readonly number[]) => {
  image.data.set([...c, 255], (y * image.width + x) * 4);
};

function photo(): Rgba {
  const image = blank(64, 64, [0, 0, 0, 255]);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot(x - 30, y - 30);
      if (d < 16) paint(image, x, y, [230, 60, 200]);
      if (d < 4) paint(image, x, y, [240, 220, 60]);
      if (Math.abs(x - 30) <= 1 && y >= 18 && y <= 22) paint(image, x, y, [HOLE - 10, HOLE - 10, HOLE - 10]);
      if (Math.abs(x - 22) <= 1 && Math.abs(y - 30) <= 1) paint(image, x, y, [DARK - 8, DARK - 8, DARK - 8]);
    }
  for (let x = 58; x < 64; x++) paint(image, x, 63, [200, 200, 200]);
  return image;
}

const rect = { x0: 0, y0: 0, x1: 64, y1: 64 };

describe('kunci latar hitam foto bunga', () => {
  it('latar hitam & celah hitam jadi transparan, bagian gelap tertutup tetap, serpihan benda lain dibuang', () => {
    const mask = keyMask(photo(), rect);
    expect(mask[30 * 64 + 30]).toBe(1);
    expect(mask[20 * 64 + 30]).toBe(0);
    expect(mask[30 * 64 + 22]).toBe(1);
    expect(mask[63 * 64 + 60]).toBe(0);
    expect(mask[0]).toBe(0);
    const box = maskBounds(mask, 64);
    expect(box.x0).toBeGreaterThanOrEqual(14);
    expect(box.x1).toBeLessThanOrEqual(47);
  });
});

describe('pewarnaan ulang kelopak', () => {
  it('hsl ↔ rgb bolak-balik', () => {
    const [h, s, l] = hsl(0.9, 0.25, 0.8);
    const back = rgb(h, s, l);
    expect(back[0]).toBeCloseTo(0.9, 5);
    expect(back[1]).toBeCloseTo(0.25, 5);
    expect(back[2]).toBeCloseTo(0.8, 5);
  });

  it('kelopak bergeser ke warna tujuan tapi tetap terang-gelapnya; benang sari beda warna tidak ikut', () => {
    const petal = [0.9, 0.24, 0.78] as const;
    const dominant = hsl(...petal)[0];
    const purple = recolorPixel(...petal, { kind: 'hue', hue: 268 }, dominant);
    expect(hsl(...purple)[0]).toBeCloseTo(268, 0);
    expect(hsl(...purple)[2]).toBeCloseTo(hsl(...petal)[2], 5);
    expect(recolorPixel(0.94, 0.86, 0.24, { kind: 'hue', hue: 268 }, dominant)).toEqual([0.94, 0.86, 0.24]);
    const white = recolorPixel(...petal, { kind: 'white' }, dominant);
    expect(hsl(...white)[1]).toBeLessThan(0.3);
    expect(Math.min(...white)).toBeGreaterThan(0.75);
    expect(recolorPixel(...petal, { kind: 'keep' }, dominant)).toEqual(petal);
  });
});

describe('atlas bunga', () => {
  const rules = { size: 128, grid: 2, pad: 0.05 };

  it('tiap entri mengisi selnya saja; sisa sel transparan tapi diberi warna rata-rata supaya mipmap tidak bertepi hitam', () => {
    const atlas = flowerAtlas({ a: photo() }, [{ source: 'a', rect, cell: 3 }], rules);
    const alpha = (x: number, y: number) => atlas.data[(y * 128 + x) * 4 + 3] ?? 0;
    expect(alpha(96, 96)).toBe(255);
    expect(alpha(32, 32)).toBe(0);
    expect(alpha(96, 32)).toBe(0);
    expect(alpha(66, 66)).toBe(0);
    const i = (32 * 128 + 32) * 4;
    expect((atlas.data[i] ?? 0) + (atlas.data[i + 1] ?? 0) + (atlas.data[i + 2] ?? 0)).toBeGreaterThan(100);
  });

  it('tangkai diambil lurus sepanjang garis batang dan memenuhi sel', () => {
    const image = blank(64, 64, [0, 0, 0, 255]);
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) if (Math.abs(x - y) / Math.SQRT2 < 3.5 && x >= 8 && x <= 52) paint(image, x, y, [120, 170, 80]);
    const atlas = flowerAtlas({ a: image }, [{ source: 'a', rect, strip: { from: [48, 48], to: [12, 12], width: 4 }, cell: 0 }], rules);
    let solid = 0;
    for (let y = 4; y < 60; y++) for (let x = 4; x < 60; x++) if ((atlas.data[(y * 128 + x) * 4 + 3] ?? 0) === 255) solid++;
    expect(solid / (56 * 56)).toBeGreaterThan(0.95);
  });

  it('daftar entri: satu kepala per warna palet, daun & tangkai di sel yang ditunjuk config', () => {
    const cells = FLOWER_ENTRIES.map((e) => e.cell);
    expect(new Set(cells).size).toBe(cells.length);
    expect(cells).toEqual(expect.arrayContaining([...Object.keys(FLOWERS.colors).keys(), FLOWERS.atlas.leaf, FLOWERS.atlas.stem]));
    expect(Math.max(...cells)).toBeLessThan(FLOWERS.atlas.grid ** 2);
  });
});
