import { describe, expect, it } from 'vitest';
import { GRID_OVERLAY } from '../../config/world';
import { bakeVector } from '../vector/bake';
import { readBaked } from '../vector/load';
import type { VectorAreaInput } from '../vector/schema';
import { groundTile, targetTile, tileFlat, usable } from './logic';

const rect = (x: number, z: number, w: number, d: number): [number, number][] => [
  [x, z],
  [x + w, z],
  [x + w, z + d],
  [x, z + d],
];

const input: VectorAreaInput = {
  id: 'uji_grid',
  width: 24,
  height: 12,
  settings: { relief: 0 },
  shapes: [
    { kind: 'field', x: 2, y: 2, w: 3, h: 3 },
    { kind: 'pond', points: rect(14, 2, 5, 5) },
    { kind: 'plateau', points: rect(8, 6, 4, 4), height: 1, edge: 'cliff' },
    { kind: 'hill', x: 20, z: 9, rx: 2, rz: 2, height: 1.6, flat: 0 },
  ],
  collisions: [{ x: 6, y: 2, w: 1, h: 1 }],
  objects: [{ kind: 'spawn', x: 1, y: 1, props: { id: 'start' } }],
};
const { baked } = bakeVector(input);
const area = readBaked(baked).area;
if (!area) throw new Error('area uji gagal dimuat');

describe('petak sasaran di depan pemain', () => {
  it('mengikuti arah hadap, termasuk diagonal', () => {
    expect(targetTile(3.5, 3.5, 's')).toEqual({ x: 3, y: 4 });
    expect(targetTile(3.5, 3.5, 'n')).toEqual({ x: 3, y: 2 });
    expect(targetTile(3.5, 3.5, 'e')).toEqual({ x: 4, y: 3 });
    expect(targetTile(3.5, 3.5, 'nw')).toEqual({ x: 2, y: 2 });
    expect(GRID_OVERLAY.reach).toBeGreaterThan(0.5);
    expect(GRID_OVERLAY.reach).toBeLessThan(1.5);
  });
});

describe('petak bisa dipakai menurut yang dipegang', () => {
  it('grid tidak tampil di air, tebing, atau luar peta', () => {
    expect(groundTile(area, { x: 3, y: 3 })).toBe(true);
    expect(groundTile(area, { x: 16, y: 4 })).toBe(false);
    expect(groundTile(area, { x: -1, y: 3 })).toBe(false);
    expect(groundTile(area, { x: 7, y: 8 })).toBe(false);
    expect(groundTile(area, { x: 10, y: 8 })).toBe(true);
  });

  it('benih hanya di ladang; alat di tanah bebas; dekor butuh tanah datar', () => {
    expect(usable(area, { x: 3, y: 3 }, 'seed')).toBe(true);
    expect(usable(area, { x: 9, y: 3 }, 'seed')).toBe(false);
    expect(usable(area, { x: 9, y: 3 }, 'tool')).toBe(true);
    expect(usable(area, { x: 6, y: 2 }, 'tool')).toBe(false);
    expect(usable(area, { x: 16, y: 4 }, 'tool')).toBe(false);
    expect(usable(area, { x: 9, y: 3 }, 'decor')).toBe(true);
    expect(tileFlat(area, { x: 19, y: 8 })).toBe(false);
    expect(usable(area, { x: 19, y: 8 }, 'decor')).toBe(false);
    expect(usable(area, { x: 19, y: 8 }, 'tool')).toBe(true);
  });
});
