import { describe, expect, it } from 'vitest';
import { FLOWERS } from '../config/world';
import type { InstancedMesh } from 'three';
import { flowerCell } from '../world/props/logic';
import { flowerData, flowerMeshes, lilyFlowerData, lilyMeshes, lilyPadData, reedData, reedMeshes, rockGeometry, rockMesh } from './decor';

describe('bunga 3D buatan kode', () => {
  it('tangkai, 2 daun & kepala bunga bertekstur foto: UV ke sel atlas, kepala ditandai untuk ganti sel per warna', () => {
    const d = flowerData();
    const n = d.positions.length / 3;
    expect(n / 3).toBeLessThanOrEqual(16);
    expect(d.uvs).toHaveLength(n * 2);
    expect(d.colors).toHaveLength(n * 3);
    const { grid } = FLOWERS.atlas;
    const cells = { head: new Set<number>(), other: new Set<number>() };
    for (let t = 0; t < n / 3; t++) {
      let u = 0;
      let v = 0;
      for (let k = 0; k < 3; k++) {
        u += (d.uvs[(t * 3 + k) * 2] ?? 0) / 3;
        v += (d.uvs[(t * 3 + k) * 2 + 1] ?? 0) / 3;
      }
      const cell = Math.floor(u * grid) + Math.floor(v * grid) * grid;
      const head = d.mask[t * 3] === 1;
      (head ? cells.head : cells.other).add(cell);
      if (head) for (let k = 0; k < 3; k++) expect(d.positions[(t * 3 + k) * 3 + 1]).toBeGreaterThanOrEqual(1);
    }
    expect([...cells.head]).toEqual([0]);
    expect([...cells.other].sort()).toEqual([FLOWERS.atlas.leaf, FLOWERS.atlas.stem].sort());
    expect(d.mask.filter((m) => m === 1)).toHaveLength(12);
    expect(Math.min(...d.bend)).toBe(0);
    expect(Math.max(...d.bend)).toBe(1);
  });

  it('sel kepala bunga mengikuti urutan warna palet', () => {
    expect(flowerCell(0)).toEqual([0, 0]);
    expect(flowerCell(FLOWERS.atlas.grid + 1)).toEqual([1 / FLOWERS.atlas.grid, 1 / FLOWERS.atlas.grid]);
  });

  it('satu InstancedMesh per blok 16 m, sel kepala per bunga sesuai warna, tanpa bayangan', () => {
    const g = flowerMeshes([
      { x: 1, y: 0, z: 1, turn: 0, height: 0.3, size: 1, color: 'ungu', phase: 0, rank: 0.5, manual: false },
      { x: 20, y: 0, z: 1, turn: 0, height: 0.3, size: 1, color: 'kuning', phase: 0, rank: 0.1, manual: false },
    ]);
    expect(g?.children).toHaveLength(2);
    expect(g?.children.every((c) => !c.castShadow)).toBe(true);
    const first = g?.children[0] as InstancedMesh | undefined;
    const cell = first?.geometry.getAttribute('aCell');
    expect(cell?.count).toBe(1);
    expect([cell?.getX(0), cell?.getY(0)]).toEqual(flowerCell(Object.keys(FLOWERS.colors).indexOf('ungu')));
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
