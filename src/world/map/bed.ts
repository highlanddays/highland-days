import { FIELD_BED } from '../../config/world';
import { GROUND_LAYERS } from '../../config/ground';
import { heightAt } from './height';
import { heightfieldOf, type AreaData } from './logic';
import { clampRegion, type TerrainMesh, type TileRegion } from './terrain';
import { farmAt } from './tiles';

type BedArea = Pick<AreaData, 'width' | 'height' | 'farmable' | 'heights' | 'terrain' | 'objects'> & Partial<Pick<AreaData, 'field'>>;

const TILLED = GROUND_LAYERS.indexOf('tilled');

export function farmableAt(area: Pick<AreaData, 'width' | 'height' | 'farmable'>, tx: number, ty: number): boolean {
  return tx >= 0 && ty >= 0 && tx < area.width && ty < area.height && farmAt(area.farmable, ty * area.width + tx);
}

export function raisedAt(
  area: Pick<AreaData, 'width' | 'height' | 'farmable'>,
  x: number,
  z: number,
  bevel: number = FIELD_BED.bevel,
): boolean {
  const e = bevel / 2;
  for (const dz of [-e, e]) for (const dx of [-e, e]) if (!farmableAt(area, Math.floor(x + dx), Math.floor(z + dz))) return false;
  return true;
}

export const bedTop = (
  area: Pick<AreaData, 'width' | 'height' | 'farmable'>,
  x: number,
  z: number,
  rules: typeof FIELD_BED = FIELD_BED,
): number => (raisedAt(area, x, z, rules.bevel) ? rules.raise + rules.lift : 0);

export function buildBeds(area: BedArea, rules: typeof FIELD_BED = FIELD_BED, region?: TileRegion): TerrainMesh {
  const mesh: TerrainMesh = {
    positions: [],
    normals: [],
    uvs: [],
    colors: [],
    layers: [],
    weights: [],
    indices: [],
    quads: { top: 0, rock: 0 },
  };
  const hf = heightfieldOf(area);
  const stops = [0, rules.bevel, 1 - rules.bevel, 1];
  const r = clampRegion(area, region);
  for (let ty = r.y0; ty < r.y1; ty++)
    for (let tx = r.x0; tx < r.x1; tx++) {
      if (!farmableAt(area, tx, ty)) continue;
      const base = mesh.positions.length / 3;
      for (const sz of stops)
        for (const sx of stops) {
          const x = tx + sx;
          const z = ty + sz;
          const up = raisedAt(area, x, z, rules.bevel);
          mesh.positions.push(x, heightAt(hf, x, z) + rules.lift + (up ? rules.raise : 0), z);
          mesh.uvs.push(x, z);
          const tone = up ? rules.topTone : rules.sideTone;
          mesh.colors.push(tone, tone, tone);
          mesh.layers.push(TILLED, TILLED, TILLED, TILLED);
          mesh.weights.push(1, 0, 0, 0);
        }
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          const a = base + r * 4 + c;
          mesh.indices.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
          mesh.quads.top++;
        }
    }
  const n = mesh.positions.length / 3;
  const acc = new Float32Array(n * 3);
  const at = (k: number) => [mesh.positions[k * 3] ?? 0, mesh.positions[k * 3 + 1] ?? 0, mesh.positions[k * 3 + 2] ?? 0] as const;
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const [ia, ib, ic] = [mesh.indices[t] ?? 0, mesh.indices[t + 1] ?? 0, mesh.indices[t + 2] ?? 0];
    const [a, b, c] = [at(ia), at(ib), at(ic)];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nx = (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0);
    const ny = (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0);
    const nz = (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0);
    for (const k of [ia, ib, ic]) {
      acc[k * 3] = (acc[k * 3] ?? 0) + nx;
      acc[k * 3 + 1] = (acc[k * 3 + 1] ?? 0) + ny;
      acc[k * 3 + 2] = (acc[k * 3 + 2] ?? 0) + nz;
    }
  }
  for (let k = 0; k < n; k++) {
    const x = acc[k * 3] ?? 0;
    const y = acc[k * 3 + 1] ?? 1;
    const z = acc[k * 3 + 2] ?? 0;
    const len = Math.hypot(x, y, z) || 1;
    mesh.normals.push(x / len, y / len, z / len);
  }
  return mesh;
}
