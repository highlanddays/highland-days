import { describe, expect, it } from 'vitest';
import { FIELD_BED } from '../../config/world';
import { GROUND_LAYERS } from '../../config/ground';
import { bedTop, buildBeds, farmableAt, raisedAt } from './bed';
import type { AreaData } from './logic';

function area(width: number, height: number, farm: (x: number, y: number) => boolean): AreaData {
  const terrain: string[] = [];
  const farmable: boolean[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const f = farm(x, y);
      farmable.push(f);
      terrain.push(f ? 'tilled' : 'grass');
    }
  return {
    id: 't',
    width,
    height,
    terrain,
    farmable,
    heights: new Array<number>(width * height).fill(0),
    objects: [],
    settings: {},
    tileset: null,
  } as unknown as AreaData;
}

describe('bedengan ladang: tepi tegas & rapi', () => {
  const a = area(6, 5, (x, y) => x >= 1 && x <= 3 && y >= 1 && y <= 2);

  it('petak ladang dikenali, di luar peta bukan ladang', () => {
    expect(farmableAt(a, 1, 1)).toBe(true);
    expect(farmableAt(a, 0, 0)).toBe(false);
    expect(farmableAt(a, -1, 1)).toBe(false);
    expect(farmableAt(a, 9, 1)).toBe(false);
  });

  it('permukaan naik hanya di dalam ladang; tepi luar tepat di garis petak (tidak meluber)', () => {
    expect(raisedAt(a, 2, 2)).toBe(true);
    expect(raisedAt(a, 1 + FIELD_BED.bevel, 1 + FIELD_BED.bevel)).toBe(true);
    expect(raisedAt(a, 1, 1.5)).toBe(false);
    expect(raisedAt(a, 0.9, 1.5)).toBe(false);
    expect(bedTop(a, 2, 2)).toBeCloseTo(FIELD_BED.raise + FIELD_BED.lift);
    expect(bedTop(a, 0.5, 0.5)).toBe(0);
  });

  it('mesh hanya menutup petak ladang, seluruhnya lapisan tanah olah, normal menghadap atas', () => {
    const m = buildBeds(a);
    const xs = m.positions.filter((_, i) => i % 3 === 0);
    const zs = m.positions.filter((_, i) => i % 3 === 2);
    expect(Math.min(...xs)).toBe(1);
    expect(Math.max(...xs)).toBe(4);
    expect(Math.min(...zs)).toBe(1);
    expect(Math.max(...zs)).toBe(3);
    expect(m.indices.length / 3).toBe(6 * 18);
    const tilled = GROUND_LAYERS.indexOf('tilled');
    expect(m.layers.every((l) => l === tilled)).toBe(true);
    for (let i = 1; i < m.normals.length; i += 3) expect(m.normals[i]).toBeGreaterThan(0.2);
  });

  it('tepi luar setinggi tanah (+angkat anti z-fight), bagian dalam naik; sambungan antarpetak ladang tetap rata', () => {
    const m = buildBeds(a);
    const ys = new Map<string, number>();
    for (let k = 0; k < m.positions.length / 3; k++)
      ys.set(`${String(m.positions[k * 3])},${String(m.positions[k * 3 + 2])}`, m.positions[k * 3 + 1] ?? 0);
    expect(ys.get('1,1')).toBeCloseTo(FIELD_BED.lift);
    expect(ys.get('2,2')).toBeCloseTo(FIELD_BED.lift + FIELD_BED.raise);
    expect(ys.get('2,1.5')).toBeUndefined();
    const inner = [...ys.entries()].filter(([k]) => k.startsWith('2,') && !k.endsWith(',1') && !k.endsWith(',3'));
    expect(inner.every(([, y]) => Math.abs(y - (FIELD_BED.lift + FIELD_BED.raise)) < 1e-6)).toBe(true);
  });

  it('peta tanpa ladang: mesh kosong', () => {
    expect(buildBeds(area(3, 3, () => false)).indices).toEqual([]);
  });
});
