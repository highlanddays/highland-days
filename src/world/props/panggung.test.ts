import { Box3, Mesh, type Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { fightingPairs, solidBoxes, stubCanvas } from '../../../tests/support/faces';
import { PANGGUNG } from '../../config/world';
import { rumahPanggung } from './panggung';
import { floorTop, panggungDepth, postSpots, stairFootprint, stairSteps, type PanggungSpec } from './panggung-plan';

const VARIANTS: Partial<PanggungSpec>[] = PANGGUNG.roofs.flatMap((roof) =>
  PANGGUNG.stairs.flatMap((stair) => [false, true].map((mirror) => ({ roof, stair, mirror, w: 5 + Number(mirror) * 1.5 }))),
);

const named = (root: Object3D, name: string): Box3[] => {
  root.updateMatrixWorld(true);
  const out: Box3[] = [];
  root.traverse((n) => {
    if (n instanceof Mesh && n.name === name) out.push(new Box3().setFromObject(n));
  });
  return out;
};

describe('denah rumah panggung (P1B-25b2a)', () => {
  it('anak tangga pas dengan tinggi lantai & tangga berada di luar badan rumah', () => {
    expect(Math.abs(stairSteps() * PANGGUNG.stair.rise - floorTop())).toBeLessThan(PANGGUNG.stair.rise / 2);
    for (const v of VARIANTS) {
      const spec = { w: v.w ?? PANGGUNG.w, d: PANGGUNG.d, stair: v.stair ?? 'depan', mirror: v.mirror ?? false };
      const f = stairFootprint(spec);
      const D = panggungDepth(spec.d);
      const outside = Math.abs(f.x) - f.w / 2 >= spec.w / 2 - 1e-6 || f.z - f.d / 2 >= D / 2 - 1e-6;
      expect(outside, JSON.stringify(spec)).toBe(true);
    }
  });

  it('tiang berjarak paling jauh satu bentang & menutup keempat sudut', () => {
    const spots = postSpots(6, 4.4);
    const xs = [...new Set(spots.map(([x]) => x))].sort((a, b) => a - b);
    const zs = [...new Set(spots.map(([, z]) => z))].sort((a, b) => a - b);
    for (const axis of [xs, zs])
      for (let i = 1; i < axis.length; i++) expect((axis[i] ?? 0) - (axis[i - 1] ?? 0)).toBeLessThanOrEqual(PANGGUNG.span + 1e-6);
    expect(xs[0]).toBeCloseTo(-3 + PANGGUNG.post);
    expect(zs.at(-1)).toBeCloseTo(panggungDepth(4.4) / 2 - PANGGUNG.post);
  });
});

describe('model rumah panggung (P1B-25b2a)', () => {
  beforeAll(stubCanvas);

  it.each(VARIANTS)('tanpa z-fighting: %j', (v) => {
    expect(fightingPairs(solidBoxes(rumahPanggung(v)))).toEqual([]);
  });

  it('setiap tiang berdiri di atas umpak batu yang menapak tanah', () => {
    const root = rumahPanggung();
    const posts = named(root, 'tiang');
    const stones = named(root, 'umpak');
    expect(posts).toHaveLength(postSpots(PANGGUNG.w, PANGGUNG.d).length);
    for (const p of posts) {
      const under = stones.find((s) => s.containsPoint(p.getCenter(p.min.clone()).setY(p.min.y + 0.001)));
      expect(under).toBeDefined();
      expect(under?.min.y).toBeLessThanOrEqual(0);
    }
  });

  it.each(PANGGUNG.stairs)('tangga %s turun dari lantai tepas sampai tanah', (stair) => {
    const root = rumahPanggung({ stair });
    const rails = named(root, 'ibu-tangga');
    expect(rails).toHaveLength(2);
    for (const r of rails) {
      expect(r.max.y).toBeGreaterThan(floorTop() - 0.1);
      expect(r.min.y).toBeLessThan(0.05);
    }
    expect(named(root, 'anak-tangga')).toHaveLength(stairSteps() - 1);
  });

  it('atap ijuk berlapis tebal, atap genteng memakai bubungan bulat; keduanya punya julang ngapak & capit gunting', () => {
    for (const roof of PANGGUNG.roofs) {
      const root = rumahPanggung({ roof });
      expect(named(root, 'julang-ngapak')).toHaveLength(2);
      expect(named(root, 'capit-gunting')).toHaveLength(4);
      expect(named(root, 'roof-cap')).toHaveLength(roof === 'genteng' ? 1 : 0);
    }
  });
});
