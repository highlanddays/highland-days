import { describe, expect, it } from 'vitest';
import { FLOWERS } from '../config/world';
import type { InstancedMesh } from 'three';
import { flowerData, flowerMeshes, lilyFlowerData, lilyMeshes, lilyPadData, reedData, reedMeshes, rockGeometry, rockMesh } from './decor';

describe('bunga 3D buatan kode', () => {
  it('kelopak (ditandai untuk warna per bunga) di puncak tangkai, tangkai melengkung dari pangkal', () => {
    const d = flowerData();
    const n = d.positions.length / 3;
    expect(d.mask.filter((m) => m === 1)).toHaveLength(FLOWERS.petals * 2 * 3);
    for (let i = 0; i < n; i++) if (d.mask[i] === 1) expect(d.positions[i * 3 + 1]).toBeGreaterThanOrEqual(1);
    expect(Math.min(...d.bend)).toBe(0);
    expect(Math.max(...d.bend)).toBe(1);
    expect(d.colors).toHaveLength(n * 3);
  });

  it('satu InstancedMesh per blok 16 m, warna kelopak per bunga, tanpa bayangan', () => {
    const g = flowerMeshes([
      { x: 1, y: 0, z: 1, turn: 0, height: 0.3, size: 1, color: 'ungu', phase: 0, rank: 0.5, manual: false },
      { x: 20, y: 0, z: 1, turn: 0, height: 0.3, size: 1, color: 'kuning', phase: 0, rank: 0.1, manual: false },
    ]);
    expect(g?.children).toHaveLength(2);
    expect(g?.children.every((c) => !c.castShadow)).toBe(true);
    expect(flowerMeshes([])).toBeNull();
  });
});

describe('batu hiasan', () => {
  it('bulat bergelombang, alas rata di tanah', () => {
    const g = rockGeometry();
    g.computeBoundingBox();
    expect(g.boundingBox?.min.y).toBeGreaterThan(-0.05);
    expect(g.boundingBox?.max.y).toBeLessThan(0.85);
    expect(g.getAttribute('color').count).toBe(g.getAttribute('position').count);
    expect(rockMesh([])).toBeNull();
    expect(rockMesh([{ x: 0, y: 0, z: 0, turn: 0, size: 0.5, squash: 0.6, tint: 0, foot: true, manual: false }])?.castShadow).toBe(true);
  });
});

describe('alang-alang & teratai buatan kode', () => {
  const reed = (x: number, rank: number) => ({ x, y: 0, z: 1, turn: 0, height: 0.8, size: 1, phase: 0, rank, manual: false });
  const lily = (x: number, bloom: boolean) => ({ x, y: 0.1, z: 1, turn: 0, size: 0.3, bloom, manual: false });

  it('alang-alang: daun runcing + tangkai berkepala cokelat, pangkal diam & ujung bergoyang', () => {
    const d = reedData();
    const n = d.positions.length / 3;
    expect(d.colors).toHaveLength(n * 3);
    expect(Math.min(...d.bend)).toBe(0);
    expect(Math.max(...d.bend)).toBe(1);
    const tops = Array.from({ length: n }, (_, i) => d.positions[i * 3 + 1] ?? 0);
    expect(Math.max(...tops)).toBeGreaterThan(0.9);
    expect(reedData(5, 0).positions.length).toBeLessThan(d.positions.length);
  });

  it('alang-alang memakai shader rumput (goyang & tersibak), per blok 16 m, urut kepadatan', () => {
    const g = reedMeshes([reed(1, 0.9), reed(2, 0.1), reed(20, 0.5)]);
    expect(g?.name).toBe('reeds');
    expect(g?.children).toHaveLength(2);
    const first = g?.children[0] as InstancedMesh;
    expect(first.geometry.getAttribute('aGrass').count).toBe(2);
    expect((first.userData.items as { rank: number }[]).map((r) => r.rank)).toEqual([0.1, 0.9]);
    expect(first.castShadow).toBe(false);
    expect(reedMeshes([])).toBeNull();
  });

  it('teratai: daun bulat berlekuk rata di air, bunga hanya untuk yang mekar', () => {
    const pad = lilyPadData(12, 0.5);
    expect(pad.positions.length / 9).toBe(12);
    const ys = pad.positions.filter((_, i) => i % 3 === 1);
    expect(Math.max(...ys)).toBeLessThan(0.05);
    expect(
      lilyFlowerData()
        .positions.filter((_, i) => i % 3 === 1)
        .every((y) => y > 0),
    ).toBe(true);
    const g = lilyMeshes([lily(1, true), lily(2, false), lily(3, false)]);
    expect(g?.getObjectByName('lily-pads')).toMatchObject({ count: 3 });
    expect(g?.getObjectByName('lily-flowers')).toMatchObject({ count: 1 });
    expect(lilyMeshes([lily(1, false)])?.getObjectByName('lily-flowers')).toBeUndefined();
    expect(lilyMeshes([])).toBeNull();
  });
});
