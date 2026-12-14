import { describe, expect, it } from 'vitest';
import { FLOWERS, LILIES, REEDS } from '../config/world';
import type { InstancedMesh, Material } from 'three';
import { flowerCell } from '../world/props/logic';
import {
  flowerData,
  flowerMeshes,
  lilyFlowerData,
  lilyMeshes,
  lilyPadData,
  reedData,
  reedMeshes,
  rockGeometry,
  rockMesh,
  thinningOrder,
} from './decor';

describe('bunga 3D buatan kode', () => {
  it('rumpun: tangkai bercabang, daun roset & kepala bunga cekung bertekstur foto (bukan lolipop), kepala ditandai untuk ganti sel per warna', () => {
    const d = flowerData();
    const n = d.positions.length / 3;
    expect(n / 3).toBeLessThanOrEqual(32);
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
      if (head) for (let k = 0; k < 3; k++) expect(d.positions[(t * 3 + k) * 3 + 1]).toBeGreaterThan(0.5);
    }
    expect([...cells.head]).toEqual([0]);
    expect([...cells.other].sort()).toEqual([FLOWERS.atlas.leaf, FLOWERS.atlas.stem].sort());
    expect(d.mask.filter((m) => m === 1)).toHaveLength(FLOWERS.stems.length * FLOWERS.head.segments * 3);
    const rims = d.positions.filter((_, i) => i % 3 === 1 && d.mask[Math.floor(i / 3)] === 1);
    expect(Math.max(...rims) - Math.min(...rims)).toBeGreaterThan(FLOWERS.head.cup);
    const low = d.positions.filter((_, i) => i % 3 === 1).filter((y, i) => y < 0.2 && d.mask[i] === 0);
    expect(low.length).toBeGreaterThanOrEqual(FLOWERS.rosette.count * 6);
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

  it('dijarangkan per tingkat grafis: batu kaki tebing & manual selalu di depan, kerikil padang diacak tetap supaya hilangnya merata', () => {
    const rock = (x: number, z: number, foot = false, manual = false) => ({
      x,
      y: 0,
      z,
      turn: 0,
      size: 0.2,
      squash: 0.6,
      tint: 0,
      foot,
      manual,
    });
    const meadow = Array.from({ length: 40 }, (_, i) => rock(i % 8, Math.floor(i / 8)));
    const list = [...meadow, rock(50, 50, true), rock(60, 60, false, true)];
    const order = thinningOrder(list);
    expect(order).toHaveLength(list.length);
    expect(new Set(order)).toEqual(new Set(list));
    expect(order.slice(0, 2).every((r) => r.foot || r.manual)).toBe(true);
    expect(thinningOrder([...list].reverse())).toEqual(order);
    const kept = order.slice(0, Math.ceil(order.length * 0.4)).filter((r) => !r.foot && !r.manual);
    expect(new Set(kept.map((r) => r.z)).size).toBeGreaterThanOrEqual(4);
    const mesh = rockMesh(list);
    expect(mesh?.userData.total).toBe(list.length);
    expect(mesh?.userData.items).toEqual(order);
  });
});

describe('alang-alang & teratai buatan kode', () => {
  const reed = (x: number, rank: number) => ({ x, y: 0, z: 1, turn: 0, height: 0.8, size: 1, phase: 0, rank, manual: false });
  const lily = (x: number, bloom: boolean) => ({ x, y: 0.1, z: 1, turn: 0, size: 0.3, bloom, manual: false });

  const cellsOf = (d: { uvs: number[]; positions: number[] }) => {
    const { grid } = FLOWERS.atlas;
    const out = new Set<number>();
    for (let t = 0; t < d.positions.length / 9; t++) {
      let u = 0;
      let v = 0;
      for (let k = 0; k < 3; k++) {
        u += (d.uvs[(t * 3 + k) * 2] ?? 0) / 3;
        v += (d.uvs[(t * 3 + k) * 2 + 1] ?? 0) / 3;
      }
      out.add(Math.floor(u * grid) + Math.floor(v * grid) * grid);
    }
    return [...out].sort((x, y) => x - y);
  };

  it('alang-alang: helai daun & malai bertekstur foto, pangkal diam & ujung bergoyang, ≤ 40 segitiga', () => {
    const d = reedData();
    const n = d.positions.length / 3;
    expect(n / 3).toBeLessThanOrEqual(40);
    expect(d.uvs).toHaveLength(n * 2);
    expect(d.mask.every((m) => m === 0)).toBe(true);
    expect(cellsOf(d)).toEqual([REEDS.cells.blade, REEDS.cells.plume]);
    expect(Math.min(...d.bend)).toBe(0);
    expect(Math.max(...d.bend)).toBe(1);
    const tops = Array.from({ length: n }, (_, i) => d.positions[i * 3 + 1] ?? 0);
    expect(Math.max(...tops)).toBeGreaterThan(0.9);
    expect(cellsOf(reedData(6, 0))).toEqual([REEDS.cells.blade]);
  });

  it('alang-alang memakai material atlas foto (goyang & tersibak), per blok 16 m, urut kepadatan', () => {
    const g = reedMeshes([reed(1, 0.9), reed(2, 0.1), reed(20, 0.5)]);
    expect(g?.name).toBe('reeds');
    expect(g?.children).toHaveLength(2);
    const first = g?.children[0] as InstancedMesh;
    expect((first.material as Material).name).toBe('flower');
    expect(first.geometry.getAttribute('aGrass').count).toBe(2);
    expect(first.geometry.getAttribute('aCell').count).toBe(2);
    expect((first.userData.items as { rank: number }[]).map((r) => r.rank)).toEqual([0.1, 0.9]);
    expect(first.castShadow).toBe(false);
    expect(reedMeshes([])).toBeNull();
  });

  it('teratai: daun bulat foto rata di air, bunga berlapis hanya untuk yang mekar', () => {
    const pad = lilyPadData();
    expect(pad.positions.length / 9).toBe(LILIES.pad.segments);
    expect(cellsOf(pad)).toEqual([LILIES.cells.pad]);
    expect(Math.max(...pad.positions.filter((_, i) => i % 3 === 1))).toBeLessThan(0.05);
    const bloom = lilyFlowerData();
    expect(bloom.positions.length / 9).toBe(LILIES.segments * LILIES.rings.length);
    expect(cellsOf(bloom)).toEqual([LILIES.cells.bloom]);
    expect(bloom.positions.filter((_, i) => i % 3 === 1).every((y) => y > 0)).toBe(true);
    const g = lilyMeshes([lily(1, true), lily(2, false), lily(3, false)]);
    expect(g?.getObjectByName('lily-pads')).toMatchObject({ count: 3 });
    expect(g?.getObjectByName('lily-flowers')).toMatchObject({ count: 1 });
    expect(((g?.getObjectByName('lily-pads') as InstancedMesh).material as Material).name).toBe('flower');
    expect(lilyMeshes([lily(1, false)])?.getObjectByName('lily-flowers')).toBeUndefined();
    expect(lilyMeshes([])).toBeNull();
  });
});
