import { Mesh, type Material, type Object3D, type Texture } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { stubCanvas } from '../../../tests/support/faces';
import { MINIMARKET, PAVING, RUKO } from '../../config/world';
import { minimarket, ruko } from './commerce';
import { carport } from './house';
import { TEX } from './textures';

const maps = (root: Object3D): Texture[] => {
  const out: Texture[] = [];
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const list = (Array.isArray(o.material) ? o.material : [o.material]) as (Material & { map?: Texture | null })[];
    for (const m of list) if (m.map) out.push(m.map);
  });
  return out;
};

const pavingOf = (root: Object3D) => maps(root).filter((t) => t.source === TEX.paving().source);

describe('lantai paving segi enam di prop luar ruangan (P1B-07c)', () => {
  beforeAll(stubCanvas);

  it('selasar ruko memakai paving dengan blok seukuran aslinya (1 ulangan per meter)', () => {
    const row = ruko({ units: 3, floors: 2, d: RUKO.d, signs: [], seed: 2 });
    const tiles = pavingOf(row);
    expect(tiles.length).toBeGreaterThan(0);
    expect(maps(row).some((t) => t.source === TEX.stone().source)).toBe(false);
    for (const t of tiles) expect(t.repeat.x).toBeGreaterThan((RUKO.unit * 3 * 0.9) / PAVING.surfaceMeters);
  });

  it('parkir minimarket (lantai & bibir landai) memakai paving, garis parkir tetap ada', () => {
    const shop = minimarket('', 4);
    const tiles = pavingOf(shop);
    expect(tiles.length).toBeGreaterThanOrEqual(2);
    for (const t of tiles) expect(t.repeat.x).toBeCloseTo((MINIMARKET.w + 0.4) / PAVING.surfaceMeters, 5);
  });

  it('lantai carport memakai paving', () => {
    expect(pavingOf(carport(0, 2, 3)).length).toBeGreaterThan(0);
  });
});
