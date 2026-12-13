import { describe, expect, it } from 'vitest';
import { blank, type Rgba } from '../scripts/lib/image';
import { AMBIENTCG } from '../scripts/models/sources';
import { isPhoto, photoLayer, shrink, tileFlip } from '../scripts/textures/photo';
import { GROUND_PHOTOS, SURFACE_PAINTERS, SURFACE_PHOTOS } from '../scripts/textures/surfaces';

const fill = (w: number, h: number, at: (x: number, y: number) => [number, number, number]): Rgba => {
  const image = blank(w, h, [0, 0, 0, 255]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) image.data.set(at(x, y), (y * w + x) * 4);
  return image;
};

const px = (data: Uint8Array, size: number, x: number, y: number) => [...data.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)];

describe('foto tekstur PBR ambientCG', () => {
  it('diperkecil dengan rata-rata kotak; foto 2:1 diulang supaya jadi persegi', () => {
    const square = fill(8, 8, (x) => (x < 4 ? [0, 0, 0] : [200, 200, 200]));
    const small = shrink(square, 2);
    expect(px(small, 2, 0, 0).slice(0, 3)).toEqual([0, 0, 0]);
    expect(px(small, 2, 1, 1).slice(0, 3)).toEqual([200, 200, 200]);
    const wide = fill(8, 4, (_, y) => (y < 2 ? [10, 10, 10] : [90, 90, 90]));
    const out = shrink(wide, 4);
    expect([0, 1, 2, 3].map((y) => px(out, 4, 0, y)[0])).toEqual([10, 90, 10, 90]);
    expect(() =>
      shrink(
        fill(6, 6, () => [0, 0, 0]),
        4,
      ),
    ).toThrow();
  });

  it('dibalik atas-bawah (data baris 0 = v 0 tanpa flipY) lalu diulang sesuai jumlah ubin', () => {
    const src = new Uint8Array(2 * 2 * 4);
    src.set([1, 1, 1, 255], 0);
    src.set([2, 2, 2, 255], 4);
    src.set([3, 3, 3, 255], 8);
    src.set([4, 4, 4, 255], 12);
    const out = tileFlip(src, 2, 2);
    expect([0, 1, 2, 3].map((x) => px(out, 4, x, 0)[0])).toEqual([3, 4, 3, 4]);
    expect([0, 1, 2, 3].map((y) => px(out, 4, 0, y)[0])).toEqual([3, 1, 3, 1]);
  });

  it('warna digelapkan AO, versi abu bisa diwarnai, kekasaran dipetakan ke rentang', () => {
    const maps: Record<string, Rgba> = {
      Color: fill(4, 4, (x) => (x < 2 ? [200, 60, 40] : [100, 30, 20])),
      NormalGL: fill(4, 4, () => [128, 128, 255]),
      Roughness: fill(4, 4, () => [255, 255, 255]),
      AmbientOcclusion: fill(4, 4, (x) => (x === 0 ? [0, 0, 0] : [255, 255, 255])),
    };
    const read = (name: string) => maps[name] ?? null;
    const plain = photoLayer(read, { id: 'x', tiles: 1 }, 4);
    expect(px(plain.albedo, 4, 1, 0)).toEqual([200, 60, 40, 255]);
    expect(px(plain.albedo, 4, 0, 0)).toEqual([100, 30, 20, 255]);
    expect(px(plain.orm, 4, 1, 0)).toEqual([255, 255, 0, 255]);
    const gray = photoLayer(read, { id: 'x', tiles: 1, gray: 0.6, rough: [0.2, 0.6], ao: 0 }, 4);
    const g = px(gray.albedo, 4, 2, 0);
    expect(g[0]).toBe(g[1]);
    expect(g[1]).toBe(g[2]);
    const mean = [0, 1, 2, 3].reduce((s, x) => s + (px(gray.albedo, 4, x, 0)[0] ?? 0), 0) / 4;
    expect(mean).toBeCloseTo(0.6 * 255, -1);
    expect(px(gray.orm, 4, 0, 0)[1]).toBe(Math.round(0.6 * 255));
    expect(() => photoLayer(() => null, { id: 'x', tiles: 1 }, 4)).toThrow();
    const tinted = photoLayer(read, { id: 'x', tiles: 1, gray: 0.6, ao: 0, tint: '#ff8000' }, 4);
    const t = px(tinted.albedo, 4, 2, 0);
    expect(t[0]).toBe(g[0]);
    expect(t[1]).toBe(Math.round((g[1] ?? 0) * (0x80 / 255)));
    expect(t[2]).toBe(0);
    const bumpy: Record<string, Rgba> = { ...maps, NormalGL: fill(4, 4, () => [228, 128, 200]) };
    const flat = photoLayer((name) => bumpy[name] ?? null, { id: 'x', tiles: 1, normal: 0 }, 4);
    expect(px(flat.normal, 4, 1, 1).slice(0, 3)).toEqual([128, 128, 255]);
    const soft = photoLayer((name) => bumpy[name] ?? null, { id: 'x', tiles: 1, normal: 0.5 }, 4);
    const full = photoLayer((name) => bumpy[name] ?? null, { id: 'x', tiles: 1 }, 4);
    expect(px(soft.normal, 4, 1, 1)[0]).toBeLessThan(px(full.normal, 4, 1, 1)[0] ?? 0);
    expect(px(soft.normal, 4, 1, 1)[0]).toBeGreaterThan(128);
  });

  it('permukaan foto terdaftar & dipatok SHA-256; yang lain tetap dilukis kode', () => {
    for (const spec of [...Object.values(SURFACE_PHOTOS), ...Object.values(GROUND_PHOTOS)]) {
      expect(isPhoto(spec)).toBe(true);
      expect(AMBIENTCG[spec.id]).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(Object.keys(SURFACE_PHOTOS).sort()).toEqual([
      'brick',
      'ceramic',
      'fabric',
      'planks',
      'plaster',
      'plasterWhite',
      'roofGray',
      'roofTiles',
      'woodFine',
      'zinc',
    ]);
    expect(Object.keys(GROUND_PHOTOS).sort()).toEqual(['carpet', 'ceramic', 'wood_floor']);
    expect(isPhoto(SURFACE_PAINTERS.bamboo)).toBe(false);
  });
});
