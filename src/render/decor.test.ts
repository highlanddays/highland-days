import { describe, expect, it } from 'vitest';
import { FLOWERS } from '../config/world';
import { flowerData, flowerMeshes, rockGeometry, rockMesh } from './decor';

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
