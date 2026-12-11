import { Box3, Mesh, type Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { fightingPairs, solidBoxes, stubCanvas } from '../../../tests/support/faces';
import { KOS } from '../../config/world';
import { kos } from './kos';
import { kosBlocks, kosSize, levelY, stairLayout, type KosSpec } from './kos-plan';

const VARIANTS: Partial<KosSpec>[] = KOS.roofs.flatMap((roof) =>
  KOS.floors.flatMap((floors) =>
    [false, true].map((mirror) => ({ roof, floors, mirror, rooms: 3 + floors - 2 + Number(mirror), seed: floors * 7 })),
  ),
);

const named = (root: Object3D, name: string): Box3[] => {
  root.updateMatrixWorld(true);
  const out: Box3[] = [];
  root.traverse((n) => {
    if (n instanceof Mesh && n.name === name) out.push(new Box3().setFromObject(n));
  });
  return out;
};

describe('denah kos (P1B-25b2b)', () => {
  it.each(VARIANTS)('tangga putar balik menyambung tanah sampai lantai teratas: %j', (v) => {
    const spec = { rooms: v.rooms ?? 4, floors: v.floors ?? 2, mirror: v.mirror ?? false };
    const lay = stairLayout(spec);
    expect(lay.flights).toHaveLength((spec.floors - 1) * 2);
    expect(lay.flights[0]?.y0).toBe(0);
    expect(lay.flights.at(-1)?.y1).toBeCloseTo(levelY(spec.floors - 1));
    for (const [i, f] of lay.flights.entries()) {
      if (i > 0) expect(f.y0).toBeCloseTo(lay.flights[i - 1]?.y1 ?? -1);
      expect(Math.abs((f.y1 - f.y0) / f.steps - KOS.stair.rise)).toBeLessThan(0.03);
      expect(f.lane).toBe(i % 2 === 0 ? 'dalam' : 'luar');
    }
    const { W, D } = kosSize(spec);
    expect(lay.back.z0).toBeGreaterThanOrEqual(-D / 2);
    const [, zone] = kosBlocks(spec);
    expect(Math.abs(zone?.x ?? 0) - (zone?.w ?? 0) / 2).toBeCloseTo(W / 2);
  });
});

describe('model kos (P1B-25b2b)', () => {
  beforeAll(stubCanvas);

  it.each(VARIANTS)('tanpa z-fighting: %j', (v) => {
    expect(fightingPairs(solidBoxes(kos(v)))).toEqual([]);
  });

  it.each(KOS.floors)('%i lantai: pintu tiap kamar, selasar berpagar di lantai atas, anak tangga menapak tanah', (floors) => {
    const spec = { rooms: 4, floors, seed: 3, mirror: false };
    const root = kos(spec);
    let doors = 0;
    root.traverse((n) => {
      if (n.name === 'pintu-kamar') doors++;
    });
    expect(doors).toBe(4 * floors);
    expect(named(root, 'selasar')).toHaveLength(floors - 1);
    const rails = named(root, 'pagar-besi');
    for (let f = 1; f < floors; f++) expect(rails.some((r) => Math.abs(r.max.y - levelY(f) - KOS.rail.h) < 0.05)).toBe(true);
    const flights = stairLayout(spec).flights;
    expect(named(root, 'anak-tangga')).toHaveLength(flights.reduce((n, f) => n + f.steps - 1, 0));
    expect(Math.min(...named(root, 'ibu-tangga').map((b) => b.min.y))).toBeLessThan(0.05);
    expect(named(root, 'bordes')).toHaveLength(flights.length);
  });

  it('atap datar ber-toren air, atap genteng berbubungan', () => {
    const flat = kos({ roof: 'datar' });
    expect(named(flat, 'toren')).toHaveLength(1);
    expect(named(flat, 'roof-cap')).toHaveLength(0);
    const tiled = kos({ roof: 'genteng' });
    expect(named(tiled, 'toren')).toHaveLength(0);
    expect(named(tiled, 'roof-cap')).toHaveLength(1);
    expect(named(tiled, 'genteng')).toHaveLength(2);
  });

  it('seed menentukan AC & jemuran secara tetap, dan berbeda antar seed', () => {
    const count = (seed: number) => {
      const root = kos({ rooms: 5, floors: 3, seed });
      return [named(root, 'ac').length, named(root, 'jemuran').length];
    };
    expect(count(11)).toEqual(count(11));
    expect(new Set([1, 2, 3, 4, 5].map((s) => count(s).join(':'))).size).toBeGreaterThan(1);
  });
});
