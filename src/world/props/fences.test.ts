import { beforeAll, describe, expect, it } from 'vitest';
import { EPS, boxes, fightingPairs, overlap, stubCanvas } from '../../../tests/support/faces';
import { fence } from './fences';

describe('pagar tanpa bidang bertumpuk', () => {
  beforeAll(stubCanvas);

  it('tembok: tutup, tiang & alas tidak punya sisi luar sebidang yang saling menimpa (z-fighting)', () => {
    expect(fightingPairs(boxes(fence(6, 'wall')))).toEqual([]);
  });

  it('tembok: topi tiang duduk tepat di puncak tiang & lebih lebar', () => {
    const parts = boxes(fence(6, 'wall'));
    const piers = parts.filter((p) => p.max.x - p.min.x < 0.5 && p.max.y - p.min.y > 1);
    const caps = parts.filter((p) => p.max.x - p.min.x < 0.5 && p.max.y - p.min.y < 0.1);
    expect(piers.length).toBeGreaterThan(1);
    for (const p of piers) {
      const cap = caps.find((c) => overlap(c, p, 'x') > 0 && Math.abs(c.min.y - p.max.y) < EPS);
      expect(cap).toBeDefined();
      if (cap) for (const a of ['x', 'z'] as const) expect(cap.max[a] - cap.min[a]).toBeGreaterThan(p.max[a] - p.min[a]);
    }
  });

  it.each(['bamboo', 'wall'] as const)('%s: bisa dibangun', (style) => {
    expect(boxes(fence(4, style)).length).toBeGreaterThan(0);
  });
});
