import { describe, expect, it } from 'vitest';
import { WORLD_VECTOR } from '../../config/world';
import { riverHit, riverMouth, riverPath } from './river';
import type { RiverShape } from './schema';

const bend: RiverShape = {
  kind: 'river',
  points: [
    [0, 5, 2, 0.3],
    [10, 5, 2, 0.3],
    [15, 10, 4, 0.8],
    [15, 20, 4, 0.8],
  ],
};

describe('garis sungai lengkung (Catmull-Rom)', () => {
  const path = riverPath(bend);

  it('melewati semua titik kendali, sampel rapat, & kelokan halus tanpa patahan', () => {
    for (const [px, pz] of bend.points) expect(path.x.some((x, k) => Math.hypot(x - px, (path.z[k] ?? 0) - pz) < 1e-6)).toBe(true);
    let worst = 0;
    for (let k = 1; k < path.x.length - 1; k++) {
      const a = Math.atan2((path.z[k] ?? 0) - (path.z[k - 1] ?? 0), (path.x[k] ?? 0) - (path.x[k - 1] ?? 0));
      const b = Math.atan2((path.z[k + 1] ?? 0) - (path.z[k] ?? 0), (path.x[k + 1] ?? 0) - (path.x[k] ?? 0));
      worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))));
      expect(Math.hypot((path.x[k] ?? 0) - (path.x[k - 1] ?? 0), (path.z[k] ?? 0) - (path.z[k - 1] ?? 0))).toBeLessThanOrEqual(
        WORLD_VECTOR.river.sample + 0.05,
      );
    }
    expect(worst).toBeLessThan(0.2);
  });

  it('lebar & kedalaman berubah halus per titik; bawaan dari bentuk atau WORLD_VECTOR', () => {
    const narrow = riverHit(path, 10, 5, 1);
    const wide = riverHit(path, 15, 10, 1);
    expect(narrow?.inside).toBeCloseTo(1, 1);
    expect(narrow?.depth).toBeCloseTo(0.3, 5);
    expect(wide?.inside).toBeCloseTo(2, 1);
    expect(wide?.depth).toBeCloseTo(0.8, 5);
    const mid = riverHit(path, 12.6, 7.4, 1);
    expect(mid?.depth).toBeGreaterThan(0.3);
    expect(mid?.depth).toBeLessThan(0.8);
    const plain = riverPath({
      kind: 'river',
      points: [
        [0, 0],
        [5, 0],
      ],
    });
    expect(plain.half[0]).toBe(WORLD_VECTOR.river.width / 2);
    expect(plain.depth[0]).toBe(WORLD_VECTOR.river.depth);
    expect(
      riverPath({
        kind: 'river',
        points: [
          [0, 0],
          [5, 0],
        ],
        width: 6,
      }).half[0],
    ).toBe(3);
  });

  it('arah alir mengikuti urutan titik (hulu → hilir), termasuk di tikungan', () => {
    const start = riverHit(path, 0.5, 5.3, 1);
    expect(start?.dx).toBeCloseTo(1, 1);
    expect(start?.dz).toBeCloseTo(0, 1);
    const end = riverHit(path, 15.3, 19.5, 1);
    expect(end?.dx).toBeCloseTo(0, 1);
    expect(end?.dz).toBeCloseTo(1, 1);
    const turn = riverHit(path, 13, 7.5, 1);
    expect(turn?.dx).toBeGreaterThan(0.3);
    expect(turn?.dz).toBeGreaterThan(0.3);
  });

  it('di luar jangkauan kotak batas → null; di luar alur → inside negatif; muara = titik terakhir', () => {
    expect(riverHit(path, 40, 40, 2)).toBeNull();
    expect(riverHit(path, 0.5, 8, 2)?.inside).toBeCloseTo(-2, 1);
    expect(riverMouth(bend)).toEqual({ x: 15, z: 20, half: 2 });
  });
});
