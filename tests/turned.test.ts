import { describe, expect, it } from 'vitest';
import { VectorBuilder } from '../scripts/world/lib.ts';
import { RUKO } from '../src/config/world';
import { minimarketBlocks, rukoBlocks } from '../src/world/props/variety';

interface Out {
  collisions: { x: number; y: number; w: number; h: number }[];
  objects: { props: Record<string, unknown> }[];
}

describe('prop berputar dengan tabrakan per bagian (P1B-25b1)', () => {
  it('footprint ruko: satu kotak per unit, menutup badan + rak di depan pintu', () => {
    const rects = rukoBlocks(3, RUKO.d);
    expect(rects).toHaveLength(3);
    expect(rects.map((r) => r.x)).toEqual([-RUKO.unit, 0, RUKO.unit]);
    for (const r of rects) {
      expect(r.z - r.d / 2).toBeCloseTo(-RUKO.d / 2, 6);
      expect(r.z + r.d / 2).toBeGreaterThan(RUKO.d / 2 + RUKO.shelf.depth);
    }
    expect(minimarketBlocks()).toHaveLength(1);
  });

  it('turned: menyimpan sudut di props & membuat kotak sumbu yang membungkus tiap bagian yang diputar', () => {
    const m = new VectorBuilder('uji', 50, 50);
    m.turned('ruko', 20, 20, 0, [{ x: 0, z: 0, w: 4, d: 2 }], { units: 1 });
    m.turned('ruko', 20, 20, 90, [{ x: 1, z: 0, w: 4, d: 2 }]);
    m.turned('ruko', 20, 20, 180, [{ x: 0, z: 1, w: 4, d: 2 }]);
    const out = m.toJSON() as Out;
    expect(out.objects.map((o) => o.props.rotation)).toEqual([0, 90, 180]);
    expect(out.objects[0]?.props.units).toBe(1);
    const [flat, quarter, half] = out.collisions;
    expect(flat).toEqual({ x: 18, y: 19, w: 4, h: 2 });
    expect(quarter?.x).toBeCloseTo(19, 6);
    expect(quarter?.y).toBeCloseTo(19, 6);
    expect(quarter?.w).toBeCloseTo(2, 6);
    expect(quarter?.h).toBeCloseTo(4, 6);
    expect(half?.y).toBeCloseTo(18, 6);
    expect(half?.h).toBeCloseTo(2, 6);
  });
});
