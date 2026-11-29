import { describe, expect, it } from 'vitest';
import { GROUND, GROUND_LAYERS } from '../src/config/ground';
import { fbm, valueNoise, voronoi } from '../scripts/textures/noise';
import { grayscale, normalFromHeight, paintLayer, paintWith } from '../scripts/textures/paint';
import { SURFACE_PAINTERS } from '../scripts/textures/surfaces';
import { SURFACE_NAMES } from '../src/config/surfaces';

describe('noise periodik (tekstur bisa diulang tanpa sambungan)', () => {
  it('valueNoise, fbm & voronoi berulang tepat di periodenya', () => {
    for (const [x, y] of [
      [0.13, 0.77],
      [2.5, 1.25],
    ] as const) {
      expect(valueNoise(x + 8, y, 8, 3)).toBeCloseTo(valueNoise(x, y, 8, 3), 10);
      expect(valueNoise(x, y + 8, 8, 3)).toBeCloseTo(valueNoise(x, y, 8, 3), 10);
    }
    expect(fbm(0.999999, 0.3, 4, 4, 9)).toBeCloseTo(fbm(-0.000001, 0.3, 4, 4, 9), 3);
    expect(voronoi(0.9999999, 0.5, 6, 2).distance).toBeCloseTo(voronoi(-0.0000001, 0.5, 6, 2).distance, 4);
  });
});

describe('lukisan tekstur tanah', () => {
  const size = 64;
  it.each(GROUND_LAYERS)(
    '%s: sambungan tepi kiri-kanan & atas-bawah mulus',
    (layer) => {
      const { albedo } = paintLayer(layer, size);
      const px = (x: number, y: number) => {
        const i = (y * size + x) * 4;
        return [albedo[i] ?? 0, albedo[i + 1] ?? 0, albedo[i + 2] ?? 0];
      };
      const diff = (a: number[], b: number[]) =>
        Math.abs((a[0] ?? 0) - (b[0] ?? 0)) + Math.abs((a[1] ?? 0) - (b[1] ?? 0)) + Math.abs((a[2] ?? 0) - (b[2] ?? 0));
      let seam = 0;
      let inner = 0;
      for (let i = 0; i < size; i++) {
        seam += diff(px(size - 1, i), px(0, i)) + diff(px(i, size - 1), px(i, 0));
        inner += diff(px(size / 2 - 1, i), px(size / 2, i)) + diff(px(i, size / 2 - 1), px(i, size / 2));
      }
      expect(seam).toBeLessThan(inner * 1.6 + size * 6);
    },
    60_000,
  );

  it('normal map: tinggi datar = (128,128,255), arah miring terbaca', () => {
    const flat = normalFromHeight(new Float32Array(16), 4, 2);
    expect([flat[0], flat[1], flat[2]]).toEqual([128, 128, 255]);
    const ramp = new Float32Array(16).map((_, i) => (i % 4) / 4);
    const n = normalFromHeight(ramp, 4, 2);
    expect(n[4 * 5]).not.toBe(128);
  });

  it('roughness disimpan abu-abu 0–255 & jumlah lapisan sesuai config', () => {
    expect(Array.from(grayscale(new Float32Array([0, 0.5, 1])).filter((_, i) => i % 4 === 0))).toEqual([0, 128, 255]);
    expect(GROUND_LAYERS.length).toBeGreaterThan(10);
    expect(GROUND.size % 64).toBe(0);
  });
});

describe('pustaka permukaan prop & bangunan', () => {
  const size = 64;
  it('setiap nama permukaan punya pelukis', () => {
    for (const n of SURFACE_NAMES) expect(SURFACE_PAINTERS[n]).toBeDefined();
  });
  it.each(SURFACE_NAMES)(
    '%s: bisa diulang tanpa sambungan',
    (name) => {
      const { albedo } = paintWith(SURFACE_PAINTERS[name], size);
      const px = (x: number, y: number) => {
        const i = (y * size + x) * 4;
        return (albedo[i] ?? 0) + (albedo[i + 1] ?? 0) + (albedo[i + 2] ?? 0);
      };
      let seam = 0;
      let inner = 0;
      for (let i = 0; i < size; i++) {
        seam += Math.abs(px(size - 1, i) - px(0, i)) + Math.abs(px(i, size - 1) - px(i, 0));
        inner += Math.abs(px(size / 2 - 1, i) - px(size / 2, i)) + Math.abs(px(i, size / 2 - 1) - px(i, size / 2));
      }
      expect(seam).toBeLessThan(inner * 1.6 + size * 6);
    },
    60_000,
  );
});
