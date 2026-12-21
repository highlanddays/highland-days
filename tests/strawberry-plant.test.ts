import { describe, expect, it } from 'vitest';
import { blank } from '../scripts/lib/image';
import {
  STRAWBERRY_ATLAS,
  STRAWBERRY_PLANT,
  berryRadius,
  paintBerry,
  paintCalyx,
  paintFlower,
  strawberryExtras,
  strawberryMesh,
  triangles,
} from '../scripts/models/plants/strawberry-shape';
import { AMBIENTCG } from '../scripts/models/sources';
import { STRAWBERRY_LEAF } from '../scripts/models/plants/strawberry';
import { MODEL_PIPELINE } from '../src/config/models';

const variants = Array.from({ length: STRAWBERRY_PLANT.variants }, (_, v) => strawberryMesh(v));

const pixel = (image: ReturnType<typeof blank>, u: number, v: number) => {
  const i = (Math.floor(v * image.height) * image.width + Math.floor(u * image.width)) * 4;
  return Array.from(image.data.slice(i, i + 4));
};

describe('tanaman stroberi hasil generator', () => {
  it('setiap varian berupa mesh utuh: normal satuan, indeks sah, atribut lengkap', () => {
    for (const mesh of variants) {
      const vertices = mesh.position.length / 3;
      expect(mesh.normal).toHaveLength(mesh.position.length);
      expect(mesh.uv).toHaveLength(vertices * 2);
      expect(mesh.color).toHaveLength(mesh.position.length);
      expect(mesh.sway).toHaveLength(vertices * 2);
      expect(mesh.index.length % 3).toBe(0);
      expect(Math.max(...mesh.index)).toBeLessThan(vertices);
      expect(mesh.position.every(Number.isFinite)).toBe(true);
      for (let i = 0; i < mesh.normal.length; i += 3)
        expect(Math.hypot(mesh.normal[i] ?? 0, mesh.normal[i + 1] ?? 0, mesh.normal[i + 2] ?? 0)).toBeCloseTo(1, 5);
    }
  });

  it('hemat segitiga supaya satu petak tetap ringan di HP', () => {
    for (const mesh of variants) expect(triangles(mesh)).toBeLessThanOrEqual(STRAWBERRY_PLANT.maxTriangles);
  });

  it('tumbuh dari tanah: tidak ada titik di bawah mulsa, tinggi & lebar seperti rumpun stroberi', () => {
    for (const mesh of variants) {
      const ys = mesh.position.filter((_, i) => i % 3 === 1);
      const xs = mesh.position.filter((_, i) => i % 3 === 0);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...ys)).toBeGreaterThan(0.15);
      expect(Math.max(...ys)).toBeLessThan(0.35);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.2);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.6);
    }
  });

  it('buah menggantung dekat tanah dan tidak ikut bergoyang angin', () => {
    for (const mesh of variants) {
      const [u0, v0, u1, v1] = STRAWBERRY_ATLAS.berry[0] ?? [0, 0, 0, 0];
      const [h0, , h1] = STRAWBERRY_ATLAS.berry[1] ?? [0, 0, 0, 0];
      let berries = 0;
      for (let i = 0; i < mesh.uv.length / 2; i++) {
        const u = mesh.uv[i * 2] ?? 0;
        const v = mesh.uv[i * 2 + 1] ?? 0;
        if (v < v0 || v > v1 || u >= Math.max(u1, h1) || u < Math.min(u0, h0)) continue;
        berries++;
        expect(mesh.position[i * 3 + 1]).toBeLessThan(0.06);
        expect(mesh.sway[i * 2]).toBe(0);
      }
      expect(berries).toBeGreaterThan(0);
    }
  });

  it('daun teratas bergoyang paling jauh, tetapi tetap pelan untuk tanaman rendah', () => {
    for (const mesh of variants) {
      const sway = mesh.sway.filter((_, i) => i % 2 === 0);
      expect(Math.max(...sway)).toBeGreaterThan(0);
      expect(Math.max(...sway)).toBeLessThanOrEqual(STRAWBERRY_PLANT.sway);
    }
  });

  it('semua UV berada di atlas', () => {
    for (const mesh of variants) for (const value of mesh.uv) expect(value >= 0 && value <= 1).toBe(true);
  });

  it('profil buah: bahu lebar, ujung runcing', () => {
    expect(berryRadius(0)).toBeCloseTo(0.5);
    expect(berryRadius(0.25)).toBeCloseTo(1);
    expect(berryRadius(1)).toBe(0);
    expect(berryRadius(0.5)).toBeGreaterThan(berryRadius(0.9));
  });

  it('atlas: buah matang merah berbiji, setengah matang pucat, kelopak & bunga berbentuk bintang', () => {
    const atlas = blank(256, 256);
    strawberryExtras(atlas, STRAWBERRY_PLANT.seed);
    const [ripe, half] = STRAWBERRY_ATLAS.berry;
    if (!ripe || !half) throw new Error('atlas buah tidak lengkap');
    const red = pixel(atlas, (ripe[0] + ripe[2]) / 2 + 0.01, ripe[1] + 0.3 * (ripe[3] - ripe[1]));
    expect(red[0]).toBeGreaterThan((red[1] ?? 0) * 2);
    const pale = pixel(atlas, (half[0] + half[2]) / 2, half[1] + 0.1 * (half[3] - half[1]));
    expect(pale[1]).toBeGreaterThan(150);
    const [c0, c1, c2, c3] = STRAWBERRY_ATLAS.calyx;
    expect(pixel(atlas, (c0 + c2) / 2, (c1 + c3) / 2)[3]).toBe(255);
    expect(pixel(atlas, c0 + 0.002, c1 + 0.002)[3]).toBe(0);
    const [f0, f1, f2, f3] = STRAWBERRY_ATLAS.flower;
    const centre = pixel(atlas, (f0 + f2) / 2, (f1 + f3) / 2);
    expect(centre[0]).toBeGreaterThan(centre[2] ?? 0);
    expect(pixel(atlas, f0 + 0.002, f1 + 0.002)[3]).toBe(0);
    const [s0, s1, s2, s3] = STRAWBERRY_ATLAS.stem;
    const stem = pixel(atlas, (s0 + s2) / 2, (s1 + s3) / 2);
    expect(stem[1]).toBeGreaterThan(stem[0] ?? 0);
  });

  it('pelukis tidak meluap melewati 255 (tanpa bercak warna salah)', () => {
    const atlas = blank(128, 128);
    for (const rect of STRAWBERRY_ATLAS.berry) paintBerry(atlas, rect, false, 3);
    paintCalyx(atlas, STRAWBERRY_ATLAS.calyx, 3);
    paintFlower(atlas, STRAWBERRY_ATLAS.flower);
    for (let i = 0; i < atlas.data.length; i += 4) {
      if ((atlas.data[i + 3] ?? 0) === 0) continue;
      const [r, g, b] = [atlas.data[i] ?? 0, atlas.data[i + 1] ?? 0, atlas.data[i + 2] ?? 0];
      expect(b > r + 60 && b > g + 60).toBe(false);
    }
  });

  it('daun memakai tekstur ambientCG berlisensi CC0 yang terdaftar & tanaman ikut dibangun', () => {
    expect(AMBIENTCG[STRAWBERRY_LEAF]).toMatch(/^[0-9a-f]{64}$/);
    expect(MODEL_PIPELINE.plants.kinds).toContain('strawberry');
  });
});
