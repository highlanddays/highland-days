import { FAR_VIEW, HEIGHT_STEP, WATER } from '../../config/world';
import { layerIndex } from '../map/blend';
import { heightAt, normalAt, type FlatField, type Heightfield } from '../map/height';
import { tileIndex, type AreaData } from '../map/logic';
import { lerpWeights, rockAmount, splatBlend, steepQuads, withLayer, type TerrainMesh, type WaterMesh } from '../map/terrain';
import { fromBase64, toBase64 } from '../vector/codec';
import type { FarData } from '../vector/schema';
import { cellOf, flat, type Cells } from '../map/pages';
import { wetTile } from '../map/tiles';

export interface FarField {
  field: FlatField;
  splat: Uint8Array;
  water: Int16Array;
  origin: { x: number; z: number };
}

export const farHeight = (far: FarField, x: number, z: number): number => heightAt(far.field, x - far.origin.x, z - far.origin.z);

export interface FarRegion {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

type Source = Pick<AreaData, 'width' | 'height' | 'terrain' | 'heights'> & { field: Heightfield; splat: Cells<Uint8Array> };

export function bakeFar(area: Source, cell: number = FAR_VIEW.cell, region?: FarRegion): FarData {
  const src = area.field;
  const sp = flat(area.splat);
  const step = Math.max(1, Math.round(cell / src.cell));
  const ia = region ? Math.round(region.x0 / src.cell) : 0;
  const ja = region ? Math.round(region.z0 / src.cell) : 0;
  const ib = region ? Math.min(src.cols, Math.round(region.x1 / src.cell)) : src.cols;
  const jb = region ? Math.min(src.rows, Math.round(region.z1 / src.cell)) : src.rows;
  const cols = Math.floor((ib - ia) / step);
  const rows = Math.floor((jb - ja) / step);
  const ox = ia * src.cell;
  const oz = ja * src.cell;
  const heights = new Int32Array((cols + 1) * (rows + 1));
  const splat = new Uint8Array(heights.length);
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const k = j * (cols + 1) + i;
      const from = (ja + j * step) * (src.cols + 1) + ia + i * step;
      heights[k] = Math.round((flat(src.data)[from] ?? 0) / FAR_VIEW.quantum);
      const w = sp[from * 3 + 2] ?? 0;
      splat[k] = (w < 128 ? sp[from * 3] : sp[from * 3 + 1]) ?? 0;
    }
  const meters = step * src.cell;
  const water = new Int16Array(cols * rows).fill(FAR_VIEW.noWater);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++)
      for (let ty = Math.floor(oz + j * meters); ty < Math.ceil(oz + (j + 1) * meters); ty++)
        for (let tx = Math.floor(ox + i * meters); tx < Math.ceil(ox + (i + 1) * meters); tx++) {
          if (tx >= area.width || ty >= area.height) continue;
          const t = tileIndex(area, tx, ty);
          if (!wetTile(area.terrain, t)) continue;
          const k = j * cols + i;
          water[k] = Math.max(water[k] ?? FAR_VIEW.noWater, area.heights[t] ?? 0);
        }
  return {
    ...(region ? { x0: ox, z0: oz } : {}),
    cell: meters,
    cols,
    rows,
    heights: toBase64(packDeltas(heights)),
    splat: toBase64(splat),
    water: toBase64(packRuns(water)),
  };
}

export function packDeltas(values: Iterable<number>): Uint8Array {
  const out: number[] = [];
  let last = 0;
  for (const v of values) {
    let z = v - last >= 0 ? (v - last) * 2 : (last - v) * 2 - 1;
    last = v;
    while (z >= 128) {
      out.push((z & 127) | 128);
      z = Math.floor(z / 128);
    }
    out.push(z);
  }
  return Uint8Array.from(out);
}

export function unpackDeltas(bytes: Uint8Array, count: number): Int32Array {
  const out = new Int32Array(count);
  let last = 0;
  let at = 0;
  for (let i = 0; i < count; i++) {
    let z = 0;
    let scale = 1;
    for (;;) {
      const b = bytes[at++] ?? 0;
      z += (b & 127) * scale;
      scale *= 128;
      if (b < 128) break;
    }
    last += z % 2 === 0 ? z / 2 : -(z + 1) / 2;
    out[i] = last;
  }
  return out;
}

export function packRuns(values: Int16Array): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < values.length;) {
    const v = values[i] ?? 0;
    let n = 1;
    while (n < 255 && values[i + n] === v) n++;
    const u = v + 32768;
    out.push(u & 255, u >> 8, n);
    i += n;
  }
  return Uint8Array.from(out);
}

export function unpackRuns(bytes: Uint8Array, count: number): Int16Array {
  const out = new Int16Array(count);
  let at = 0;
  for (let i = 0; i + 2 < bytes.length && at < count; i += 3)
    out.fill((bytes[i] ?? 0) + (bytes[i + 1] ?? 128) * 256 - 32768, at, (at += bytes[i + 2] ?? 0));
  return out;
}

export function decodeFar(d: FarData): FarField {
  const count = (d.cols + 1) * (d.rows + 1);
  const heights = unpackDeltas(fromBase64(d.heights), count);
  const layer = fromBase64(d.splat);
  const splat = new Uint8Array(count * 3);
  for (let k = 0; k < count; k++) splat[k * 3] = splat[k * 3 + 1] = layer[k] ?? 0;
  return {
    field: { cols: d.cols, rows: d.rows, cell: d.cell, data: Float32Array.from(heights, (h) => h * FAR_VIEW.quantum) },
    splat,
    water: unpackRuns(fromBase64(d.water), d.cols * d.rows),
    origin: { x: d.x0 ?? 0, z: d.z0 ?? 0 },
  };
}

const span = (far: FarField, r: FarRegion) => {
  const { cell, cols, rows } = far.field;
  const clamp = (v: number, max: number) => Math.min(max, Math.max(0, Math.round(v / cell)));
  const { x, z } = far.origin;
  return { i0: clamp(r.x0 - x, cols), j0: clamp(r.z0 - z, rows), i1: clamp(r.x1 - x, cols), j1: clamp(r.z1 - z, rows) };
};

const heightOf = (hf: Heightfield, i: number, j: number) => cellOf(hf.data, hf.cols + 1, 1, i, j);

const UNIT: { u: number; v: number }[] = [
  { u: 0, v: 0 },
  { u: 1, v: 0 },
  { u: 0, v: 1 },
  { u: 1, v: 1 },
];

const ABYSS = WATER.look.sea.abyss[1];

const surfaceOf = (far: FarField, i: number, j: number): number | null => {
  const level = far.water[j * far.field.cols + i] ?? FAR_VIEW.noWater;
  return level === FAR_VIEW.noWater ? null : level * HEIGHT_STEP + WATER.surface;
};

export function drowned(far: FarField, i: number, j: number): boolean {
  const top = surfaceOf(far, i, j);
  if (top === null) return false;
  return UNIT.every(({ u, v }) => top - heightOf(far.field, i + u, j + v) >= ABYSS);
}

export function openSea(far: FarField, region: FarRegion): boolean {
  const s = span(far, region);
  const floor = heightOf(far.field, s.i0, s.j0);
  for (let j = s.j0; j < s.j1; j++)
    for (let i = s.i0; i < s.i1; i++) if (surfaceOf(far, i, j) === null || heightOf(far.field, i, j) !== floor) return false;
  for (let j = s.j0; j <= s.j1; j++) for (let i = s.i0; i <= s.i1; i++) if (heightOf(far.field, i, j) !== floor) return false;
  return s.i1 > s.i0 && s.j1 > s.j0;
}

export function farTerrain(far: FarField, region: FarRegion): TerrainMesh {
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
  const hf = far.field;
  const s = span(far, region);
  const steep = steepQuads(hf, { i0: s.i0 - 1, j0: s.j0 - 1, i1: s.i1 + 1, j1: s.j1 + 1 });
  const cliff = layerIndex('cliff');
  const push = (x: number, y: number, z: number, normal: readonly number[], layers: readonly number[], weights: readonly number[]) => {
    mesh.positions.push(x, y, z);
    mesh.normals.push(...normal);
    mesh.uvs.push(x, z);
    mesh.colors.push(1, 1, 1);
    mesh.layers.push(...layers);
    mesh.weights.push(...weights);
  };
  const blendAt = (i: number, j: number) => {
    const painted = splatBlend(far.splat, hf, i, j);
    const corners = [
      rockAmount(hf, steep, i, j),
      rockAmount(hf, steep, i, j + 1),
      rockAmount(hf, steep, i + 1, j + 1),
      rockAmount(hf, steep, i + 1, j),
    ];
    return withLayer(painted.layers, painted.weights, corners, cliff);
  };
  const same = (a: readonly number[] | null, b: readonly number[] | null) => a !== null && b !== null && a.every((x, k) => x === b[k]);
  const flatOf = (i: number, j: number, blend: ReturnType<typeof blendAt>): number[] | null => {
    if (steep[j * hf.cols + i] === 1) return null;
    const corners = UNIT.map(({ u, v }) => [
      heightOf(hf, i + u, j + v),
      ...normalAt(hf, i + u, j + v),
      ...lerpWeights(blend.weights, u, v),
    ]);
    const [first = null] = corners;
    return corners.every((c) => same(c, first)) && first ? [...first, ...blend.layers] : null;
  };
  for (let j = s.j0; j < s.j1; j++)
    for (let i = s.i0; i < s.i1; i++) {
      if (drowned(far, i, j)) continue;
      const blend = blendAt(i, j);
      const flat = flatOf(i, j, blend);
      let end = i + 1;
      if (flat) while (end < s.i1 && !drowned(far, end, j) && same(flatOf(end, j, blendAt(end, j)), flat)) end++;
      const base = mesh.positions.length / 3;
      for (const { u, v } of UNIT) {
        const at = u === 0 ? i : end;
        push(
          at * hf.cell + far.origin.x,
          heightOf(hf, at, j + v) - FAR_VIEW.sink,
          (j + v) * hf.cell + far.origin.z,
          normalAt(hf, at, j + v),
          blend.layers,
          lerpWeights(blend.weights, u, v),
        );
      }
      mesh.indices.push(base, base + 2, base + 3, base, base + 3, base + 1);
      if (steep[j * hf.cols + i] === 1) mesh.quads.rock++;
      else mesh.quads.top += end - i;
      i = end - 1;
    }
  const edge = (i: number, j: number, di: number, dj: number, qi: number, qj: number) => {
    if (drowned(far, qi, qj)) return;
    const blend = blendAt(qi, qj);
    const weight = (a: number, b: number) => lerpWeights(blend.weights, a - qi, b - qj);
    const base = mesh.positions.length / 3;
    for (const [a, b] of [
      [i, j],
      [i + di, j + dj],
    ] as const) {
      const y = heightOf(hf, a, b) - FAR_VIEW.sink;
      const n = normalAt(hf, a, b);
      push(a * hf.cell + far.origin.x, y, b * hf.cell + far.origin.z, n, blend.layers, weight(a, b));
      push(a * hf.cell + far.origin.x, y - FAR_VIEW.skirt, b * hf.cell + far.origin.z, n, blend.layers, weight(a, b));
    }
    mesh.indices.push(base, base + 1, base + 3, base, base + 3, base + 2, base, base + 3, base + 1, base, base + 2, base + 3);
  };
  for (let i = s.i0; i < s.i1; i++) {
    edge(i, s.j0, 1, 0, i, s.j0);
    edge(i, s.j1, 1, 0, i, s.j1 - 1);
  }
  for (let j = s.j0; j < s.j1; j++) {
    edge(s.i0, j, 0, 1, s.i0, j);
    edge(s.i1, j, 0, 1, s.i1 - 1, j);
  }
  return mesh;
}

export function farWater(far: FarField, region: FarRegion): WaterMesh {
  const mesh: WaterMesh = { positions: [], uvs: [], flows: [], depths: [], seas: [], indices: [] };
  const hf = far.field;
  const s = span(far, region);
  const depthOf = (i: number, j: number, surface: number) => Math.max(0, surface - heightOf(hf, i, j));
  const even = (i: number, j: number, surface: number): number | null => {
    if (drowned(far, i, j)) return ABYSS;
    const d = depthOf(i, j, surface);
    return UNIT.every(({ u, v }) => depthOf(i + u, j + v, surface) === d) ? d : null;
  };
  for (let j = s.j0; j < s.j1; j++)
    for (let i = s.i0; i < s.i1; i++) {
      const level = far.water[j * hf.cols + i] ?? FAR_VIEW.noWater;
      if (level === FAR_VIEW.noWater) continue;
      const surface = level * HEIGHT_STEP + WATER.surface;
      const flat = even(i, j, surface);
      let end = i + 1;
      if (flat !== null) while (end < s.i1 && far.water[j * hf.cols + end] === level && even(end, j, surface) === flat) end++;
      const base = mesh.positions.length / 3;
      for (const { u, v } of UNIT) {
        const at = u === 0 ? i : end;
        const x = at * hf.cell + far.origin.x;
        const z = (j + v) * hf.cell + far.origin.z;
        mesh.positions.push(x, surface, z);
        mesh.uvs.push(x, -z);
        mesh.flows.push(0, 0);
        mesh.depths.push(flat ?? depthOf(at, j + v, surface));
        mesh.seas.push(level === 0 ? 1 : 0);
      }
      mesh.indices.push(base, base + 2, base + 3, base, base + 3, base + 1);
      i = end - 1;
    }
  return mesh;
}

export interface Span {
  start: number;
  end: number;
}

export interface MergedFar {
  terrain: TerrainMesh;
  water: WaterMesh;
  spans: Map<string, { terrain: Span; water: Span }>;
}

export function mergeFar(parts: readonly { key: string; terrain: TerrainMesh; water: WaterMesh }[]): MergedFar {
  const terrain: TerrainMesh = {
    positions: [],
    normals: [],
    uvs: [],
    colors: [],
    layers: [],
    weights: [],
    indices: [],
    quads: { top: 0, rock: 0 },
  };
  const water: WaterMesh = { positions: [], uvs: [], flows: [], depths: [], seas: [], indices: [] };
  const spans = new Map<string, { terrain: Span; water: Span }>();
  const append = (into: number[], from: readonly number[]) => {
    for (const v of from) into.push(v);
  };
  for (const p of parts) {
    const t0 = terrain.positions.length / 3;
    const w0 = water.positions.length / 3;
    const ti = terrain.indices.length;
    const wi = water.indices.length;
    append(terrain.positions, p.terrain.positions);
    append(terrain.normals, p.terrain.normals);
    append(terrain.uvs, p.terrain.uvs);
    append(terrain.colors, p.terrain.colors);
    append(terrain.layers, p.terrain.layers);
    append(terrain.weights, p.terrain.weights);
    for (const i of p.terrain.indices) terrain.indices.push(i + t0);
    terrain.quads.top += p.terrain.quads.top;
    terrain.quads.rock += p.terrain.quads.rock;
    append(water.positions, p.water.positions);
    append(water.uvs, p.water.uvs);
    append(water.flows, p.water.flows);
    append(water.depths, p.water.depths);
    append(water.seas, p.water.seas);
    for (const i of p.water.indices) water.indices.push(i + w0);
    spans.set(p.key, { terrain: { start: ti, end: terrain.indices.length }, water: { start: wi, end: water.indices.length } });
  }
  return { terrain, water, spans };
}

export function pickInto(all: ArrayLike<number>, spans: readonly Span[], out: Uint32Array): number {
  let at = 0;
  for (const s of spans) for (let i = s.start; i < s.end; i++) out[at++] = all[i] ?? 0;
  return at;
}

export function coarsen(far: FarField, k: number): FarField {
  if (k <= 1) return far;
  const { cols, rows, cell, data } = far.field;
  const c = Math.floor(cols / k);
  const r = Math.floor(rows / k);
  const heights = new Float32Array((c + 1) * (r + 1));
  const splat = new Uint8Array(heights.length * 3);
  for (let j = 0; j <= r; j++)
    for (let i = 0; i <= c; i++) {
      const to = j * (c + 1) + i;
      const from = j * k * (cols + 1) + i * k;
      heights[to] = data[from] ?? 0;
      splat.set(far.splat.subarray(from * 3, from * 3 + 3), to * 3);
    }
  const water = new Int16Array(c * r).fill(FAR_VIEW.noWater);
  for (let j = 0; j < r; j++)
    for (let i = 0; i < c; i++)
      for (let b = 0; b < k; b++)
        for (let a = 0; a < k; a++)
          water[j * c + i] = Math.max(water[j * c + i] ?? FAR_VIEW.noWater, far.water[(j * k + b) * cols + i * k + a] ?? FAR_VIEW.noWater);
  return { field: { cols: c, rows: r, cell: cell * k, data: heights }, splat, water, origin: far.origin };
}

export function regionsNear(
  g: { cols: number; rows: number; size: number },
  x: number,
  z: number,
  reach: number,
): { cx: number; cz: number }[] {
  const out: { cx: number; cz: number }[] = [];
  for (let cz = 0; cz < g.rows; cz++)
    for (let cx = 0; cx < g.cols; cx++) {
      const dx = Math.max(cx * g.size - x, 0, x - (cx + 1) * g.size);
      const dz = Math.max(cz * g.size - z, 0, z - (cz + 1) * g.size);
      if (Math.hypot(dx, dz) <= reach) out.push({ cx, cz });
    }
  return out;
}
