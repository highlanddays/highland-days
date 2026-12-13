import { describe, expect, it } from 'vitest';
import { KEEP, dilate, encodeIds, luma, rasterize, regionLuma, regionMatcher, type RegionSpec, type Vec3 } from '../scripts/models/regions';

const SPEC: RegionSpec = {
  size: 4,
  tolerance: 40,
  regions: ['hair', 'shoes'],
  rules: [
    { region: 'keep', colors: ['#000000'], min: [-1, -1, 0.6] },
    { region: 'hair', colors: ['#402010'], min: [-1, -1, 0.6] },
    { region: 'shoes', colors: ['#402010'], max: [1, 1, 0.2] },
  ],
};

describe('peta bagian maskot (P1B-08b4)', () => {
  it('warna sama dibedakan oleh posisi 3D: cokelat di kepala = rambut, di kaki = sepatu', () => {
    const match = regionMatcher(SPEC);
    expect(match([0x40, 0x20, 0x10], [0, 0, 0.9])).toBe(1);
    expect(match([0x40, 0x20, 0x10], [0, 0, 0.1])).toBe(2);
    expect(match([0x40, 0x20, 0x10], [0, 0, 0.4])).toBe(KEEP);
  });

  it('warna di luar toleransi & aturan keep (mata) tidak diwarnai ulang', () => {
    const match = regionMatcher(SPEC);
    expect(match([0xff, 0xff, 0xff], [0, 0, 0.9])).toBe(KEEP);
    expect(match([0x05, 0x03, 0x02], [0, 0, 0.9])).toBe(KEEP);
    expect(match([0x48, 0x28, 0x14], [0, 0, 0.9])).toBe(1);
  });

  it('bagian tak dikenal & bagian terlalu banyak ditolak', () => {
    expect(() => regionMatcher({ ...SPEC, rules: [{ region: 'topi', colors: ['#000000'] }] })).toThrow('topi');
    expect(() => regionMatcher({ ...SPEC, regions: Array.from({ length: 16 }, (_, i) => `r${i}`) })).toThrow('terlalu banyak');
  });

  it('segitiga UV dirasterisasi dengan posisi 3D terinterpolasi; texel kosong ditandai 255', () => {
    const seen: Vec3[] = [];
    const ids = rasterize(
      [
        {
          uv: [
            [0, 0],
            [1, 0],
            [0, 1],
          ],
          pos: [
            [0, 0, 0],
            [1, 0, 0],
            [0, 0, 1],
          ],
        },
      ],
      4,
      () => [0, 0, 0],
      (_, at) => {
        seen.push(at);
        return at[2] > 0.3 ? 2 : 1;
      },
    );
    expect(ids[0]).toBe(1);
    expect(ids[3 * 4]).toBe(2);
    expect(ids[15]).toBe(255);
    expect(seen.every(([x, , z]) => x >= -0.2 && z >= -0.2 && x + z <= 1.2)).toBe(true);
  });

  it('pelebaran tepi mengisi celah antar pulau UV; sisa celah jadi KEEP', () => {
    const ids = Uint8Array.from([3, 255, 255, 255]);
    expect([...dilate(ids, 2, 1)]).toEqual([3, 3, 3, KEEP]);
    expect([...dilate(ids, 2, 2)]).toEqual([3, 3, 3, 3]);
  });

  it('kecerahan rata-rata per bagian dihitung di ruang linear (untuk menjaga lipatan saat diwarnai)', () => {
    const ids = Uint8Array.from([1, 1, 2, 0]);
    const colors: Vec3[] = [
      [255, 255, 255],
      [0, 0, 0],
      [128, 128, 128],
      [10, 10, 10],
    ];
    const out = regionLuma(ids, 2, (x, y) => colors[y * 2 + x] ?? [0, 0, 0], 3);
    expect(out[0]).toBeCloseTo(0.5, 4);
    expect(out[1]).toBeCloseTo(luma([128, 128, 128]), 4);
    expect(out[2]).toBe(0);
    expect(luma([128, 128, 128])).toBeCloseTo(0.2158, 3);
    expect([...encodeIds(Uint8Array.from([0, 1, 9]))]).toEqual([0, 16, 144]);
  });
});
