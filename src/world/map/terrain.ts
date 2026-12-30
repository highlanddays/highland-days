import { GRAPHICS } from '../../config/graphics';
import { HEIGHT_STEP, TERRAIN_LOOK, TERRAIN_SHAPE, WATER, WATER_DEPTH, WORLD_VECTOR } from '../../config/world';
import { cornerMix, layerIndex, quadBlend } from './blend';
import { tileHash } from './hash';
import { elevation, heightfieldOf, seaAt, tileIndex, tileLevel, type AreaData } from './logic';
import { heightAt, normalAt, sampleAt, valueNoise, type Heightfield } from './height';
import { exitRect, riverExits } from '../water/logic';
import { flowAt, flowField, smoothFlow, type FlowField } from '../water/flow';
import { cellOf, type Cells } from './pages';
import { wetTile, kindAt } from './tiles';

export interface TerrainMesh {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  layers: number[];
  weights: number[];
  indices: number[];
  quads: { top: number; rock: number };
}

type Area = Pick<AreaData, 'width' | 'height' | 'heights' | 'terrain' | 'objects'> &
  Partial<Pick<AreaData, 'field' | 'splat' | 'settings'>>;

export interface TileRegion {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const clampRegion = (area: { width: number; height: number }, r?: TileRegion): TileRegion => ({
  x0: Math.max(0, r?.x0 ?? 0),
  y0: Math.max(0, r?.y0 ?? 0),
  x1: Math.min(area.width, r?.x1 ?? area.width),
  y1: Math.min(area.height, r?.y1 ?? area.height),
});

export { tileHash };

export type Weights = [number, number, number, number];
type Layers = [number, number, number, number];

export const lerpWeights = (w: Weights[], u: number, v: number): Weights => {
  const [a, b, c, d] = [w[0] ?? [1, 0, 0, 0], w[1] ?? [1, 0, 0, 0], w[2] ?? [1, 0, 0, 0], w[3] ?? [1, 0, 0, 0]];
  return a.map((_, k) => {
    const left = (a[k] ?? 0) * (1 - v) + (b[k] ?? 0) * v;
    const right = (d[k] ?? 0) * (1 - v) + (c[k] ?? 0) * v;
    return left * (1 - u) + right * u;
  }) as Weights;
};

const lerp4 = (q: readonly number[], u: number, v: number) =>
  ((q[0] ?? 0) * (1 - v) + (q[1] ?? 0) * v) * (1 - u) + ((q[3] ?? 0) * (1 - v) + (q[2] ?? 0) * v) * u;

export function withLayer(layers: Layers, weights: Weights[], amounts: number[], layer: number): { layers: Layers; weights: Weights[] } {
  if (amounts.every((r) => r <= 0)) return { layers, weights };
  let slot = layers.indexOf(layer);
  const keep = slot >= 0;
  if (!keep) {
    const load = [0, 1, 2, 3].map((k) => weights.reduce((sum, w) => sum + (w[k] ?? 0), 0));
    slot = load.reduce((best, l, k) => (l <= (load[best] ?? Infinity) ? k : best), 0);
  }
  const out = [...layers] as Layers;
  out[slot] = layer;
  return {
    layers: out,
    weights: weights.map((w, v) => {
      const r = Math.min(1, Math.max(0, amounts[v] ?? 0));
      const rest = keep ? [...w] : w.map((x, k) => (k === slot ? 0 : x));
      const sum = rest.reduce((a, b) => a + b, 0);
      const mixed = rest.map((x) => (sum > 0 ? (x / sum) * (1 - r) : 0)) as Weights;
      mixed[slot] = (mixed[slot] ?? 0) + (sum > 0 ? r : 1);
      return mixed;
    }),
  };
}

export function splatBlend(
  splat: Cells<Uint8Array>,
  hf: Heightfield,
  i0: number,
  j0: number,
  hard = false,
): { layers: Layers; weights: Weights[] } {
  const corners = [
    [i0, j0],
    [i0, j0 + 1],
    [i0 + 1, j0 + 1],
    [i0 + 1, j0],
  ].map(([i, j]) => {
    const at = (k: number) => cellOf(splat, hf.cols + 1, 3, i ?? 0, j ?? 0, k);
    const w = at(2) / 255;
    const mix = new Map<number, number>([[at(0), 1 - w]]);
    const second = at(1);
    return mix.set(second, (mix.get(second) ?? 0) + w);
  });
  const totals = new Map<number, number>();
  for (const c of corners) for (const [l, w] of c) totals.set(l, (totals.get(l) ?? 0) + w);
  const picked = [...totals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 4)
    .map(([l]) => l);
  if (hard)
    return { layers: [picked[0] ?? 0, picked[0] ?? 0, picked[0] ?? 0, picked[0] ?? 0], weights: corners.map((): Weights => [1, 0, 0, 0]) };
  while (picked.length < 4) picked.push(picked[0] ?? 0);
  const layers = picked as Layers;
  const unique = layers.map((l, i) => layers.indexOf(l) === i);
  return {
    layers,
    weights: corners.map((c) => {
      const w = layers.map((l, i) => (unique[i] ? (c.get(l) ?? 0) : 0)) as Weights;
      const sum = w[0] + w[1] + w[2] + w[3];
      return sum > 0 ? (w.map((x) => x / sum) as Weights) : [1, 0, 0, 0];
    }),
  };
}

export function steepQuads(hf: Heightfield, span?: { i0: number; j0: number; i1: number; j1: number }): Uint8Array {
  const out = new Uint8Array(hf.cols * hf.rows);
  const j1 = Math.min(hf.rows, span?.j1 ?? hf.rows);
  const i1 = Math.min(hf.cols, span?.i1 ?? hf.cols);
  for (let j = Math.max(0, span?.j0 ?? 0); j < j1; j++)
    for (let i = Math.max(0, span?.i0 ?? 0); i < i1; i++) {
      const hs = [sampleAt(hf, i, j), sampleAt(hf, i, j + 1), sampleAt(hf, i + 1, j + 1), sampleAt(hf, i + 1, j)];
      if ((Math.max(...hs) - Math.min(...hs)) / hf.cell > TERRAIN_SHAPE.rockGrade) out[j * hf.cols + i] = 1;
    }
  return out;
}

const around = (f: number) => (Number.isInteger(f) ? [f - 1, f] : [Math.floor(f)]);

function touchingQuads(hf: Heightfield, steep: Uint8Array, fi: number, fj: number): { steep: number; total: number } {
  let count = 0;
  let total = 0;
  for (const j of around(fj))
    for (const i of around(fi)) {
      if (i < 0 || j < 0 || i >= hf.cols || j >= hf.rows) continue;
      total++;
      count += steep[j * hf.cols + i] ?? 0;
    }
  return { steep: count, total };
}

export function rockAmount(hf: Heightfield, steep: Uint8Array, i: number, j: number): number {
  const t = touchingQuads(hf, steep, i, j);
  return t.total > 0 ? t.steep / t.total : 0;
}

function smoothNormal(hf: Heightfield, x: number, z: number): [number, number, number] {
  const fi = Math.min(hf.cols - 1, Math.max(0, Math.floor(x / hf.cell)));
  const fj = Math.min(hf.rows - 1, Math.max(0, Math.floor(z / hf.cell)));
  const u = x / hf.cell - fi;
  const v = z / hf.cell - fj;
  const ns = [normalAt(hf, fi, fj), normalAt(hf, fi, fj + 1), normalAt(hf, fi + 1, fj + 1), normalAt(hf, fi + 1, fj)];
  const n = [0, 1, 2].map((k) =>
    lerp4(
      ns.map((q) => q[k] ?? 0),
      u,
      v,
    ),
  );
  const len = Math.hypot(n[0] ?? 0, n[1] ?? 1, n[2] ?? 0) || 1;
  return [(n[0] ?? 0) / len, (n[1] ?? 1) / len, (n[2] ?? 0) / len];
}

export function rockPoint(hf: Heightfield, x: number, z: number): [number, number, number] {
  const y = heightAt(hf, x, z);
  const [nx, , nz] = smoothNormal(hf, x, z);
  const h = Math.hypot(nx, nz);
  if (h < 1e-3) return [x, y, z];
  const { amp, size } = TERRAIN_SHAPE.rock;
  const k = amp * valueNoise(x / size + y * 0.9, z / size - y * 0.7, 29);
  return [x + (nx / h) * k, y, z + (nz / h) * k];
}

function rockNormal(hf: Heightfield, x: number, z: number): [number, number, number] {
  const e = hf.cell * 0.08;
  const px = rockPoint(hf, x + e, z);
  const mx = rockPoint(hf, x - e, z);
  const pz = rockPoint(hf, x, z + e);
  const mz = rockPoint(hf, x, z - e);
  const dx = [px[0] - mx[0], px[1] - mx[1], px[2] - mx[2]] as const;
  const dz = [pz[0] - mz[0], pz[1] - mz[1], pz[2] - mz[2]] as const;
  const n = [dz[1] * dx[2] - dz[2] * dx[1], dz[2] * dx[0] - dz[0] * dx[2], dz[0] * dx[1] - dz[1] * dx[0]] as const;
  const len = Math.hypot(...n);
  return len > 1e-9 ? [n[0] / len, n[1] / len, n[2] / len] : smoothNormal(hf, x, z);
}

export function shoreShade(y: number, surface: number | null): number {
  if (surface === null) return 1;
  const { band, wet, deep } = TERRAIN_SHAPE.shore;
  const above = y - surface;
  if (above >= 0) {
    const t = Math.min(1, above / band);
    return 1 - wet * (1 - t * t * (3 - 2 * t));
  }
  const t = Math.min(1, -above / Math.max(0.05, WATER_DEPTH + WATER.surface));
  return 1 - wet - (deep - wet) * t;
}

export function shoreSurface(area: Pick<AreaData, 'width' | 'height' | 'terrain' | 'heights'>, x: number, z: number): number | null {
  let best: number | null = null;
  for (const dz of [-0.6, 0, 0.6])
    for (const dx of [-0.6, 0, 0.6]) {
      const tx = Math.floor(x + dx);
      const tz = Math.floor(z + dz);
      if (tx < 0 || tz < 0 || tx >= area.width || tz >= area.height) continue;
      const i = tileIndex(area, tx, tz);
      if (!wetTile(area.terrain, i)) continue;
      const s = (area.heights[i] ?? 0) * HEIGHT_STEP + WATER.surface;
      best = best === null ? s : Math.max(best, s);
    }
  return best;
}

export function buildTerrain(area: Area, region?: TileRegion, rockSubdiv: number = TERRAIN_SHAPE.rock.subdiv): TerrainMesh {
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
  const blendArea = {
    width: area.width,
    height: area.height,
    terrain: area.terrain,
    level: (x: number, y: number) => tileLevel(area, x, y),
  };
  const hf = heightfieldOf(area);
  const per = Math.round(1 / hf.cell);
  const cliff = layerIndex('cliff');
  const hardFloor = area.settings?.interior === true;
  const r = clampRegion(area, region);
  const steep = steepQuads(hf, { i0: r.x0 * per - 1, j0: r.y0 * per - 1, i1: r.x1 * per + 1, j1: r.y1 * per + 1 });
  const rockAt = (i: number, j: number) => rockAmount(hf, steep, i, j);
  const sub = Math.max(1, Math.round(rockSubdiv));
  for (let y = r.y0; y < r.y1; y++)
    for (let x = r.x0; x < r.x1; x++) {
      const terrain = kindAt(area.terrain, tileIndex(area, x, y)) ?? 'grass';
      const tile = quadBlend(
        (
          [
            [x, y],
            [x, y + 1],
            [x + 1, y + 1],
            [x + 1, y],
          ] as const
        ).map(([cx, cy]) => cornerMix(blendArea, x, y, cx, cy)),
        layerIndex(terrain),
      );
      const shade = 1 + (tileHash(x, y, 1) - 0.5) * 2 * TERRAIN_LOOK.jitter;
      for (let sj = 0; sj < per; sj++)
        for (let si = 0; si < per; si++) {
          const i0 = x * per + si;
          const j0 = y * per + sj;
          const rocky = steep[j0 * hf.cols + i0] === 1;
          const k = rocky ? sub : 1;
          const corners = [rockAt(i0, j0), rockAt(i0, j0 + 1), rockAt(i0 + 1, j0 + 1), rockAt(i0 + 1, j0)];
          const points: { u: number; v: number }[] = [];
          for (let b = 0; b <= k; b++) for (let a = 0; a <= k; a++) points.push({ u: a / k, v: b / k });
          const painted = area.splat ? splatBlend(area.splat, hf, i0, j0, hardFloor) : null;
          const blend = withLayer(
            painted?.layers ?? tile.layers,
            points.map(({ u, v }) =>
              painted ? lerpWeights(painted.weights, u, v) : lerpWeights(tile.weights, (si + u) * hf.cell, (sj + v) * hf.cell),
            ),
            points.map(({ u, v }) => (rocky && u > 0 && u < 1 && v > 0 && v < 1 ? 1 : lerp4(corners, u, v))),
            cliff,
          );
          const base = mesh.positions.length / 3;
          points.forEach(({ u, v }, n) => {
            const fi = i0 + u;
            const fj = j0 + v;
            const px = fi * hf.cell;
            const pz = fj * hf.cell;
            const t = touchingQuads(hf, steep, fi, fj);
            const moved = rocky && t.steep === t.total && fi > 0 && fj > 0 && fi < hf.cols && fj < hf.rows;
            const exact = u % 1 === 0 && v % 1 === 0;
            const pos = moved ? rockPoint(hf, px, pz) : ([px, heightAt(hf, px, pz), pz] as const);
            mesh.positions.push(...pos);
            mesh.normals.push(...(moved ? rockNormal(hf, px, pz) : exact ? normalAt(hf, fi, fj) : smoothNormal(hf, px, pz)));
            mesh.uvs.push(px, pz);
            const tone = shade * shoreShade(pos[1], shoreSurface(area, px, pz));
            mesh.colors.push(tone, tone, tone);
            mesh.layers.push(...blend.layers);
            mesh.weights.push(...(blend.weights[n] ?? [1, 0, 0, 0]));
          });
          for (let b = 0; b < k; b++)
            for (let a = 0; a < k; a++) {
              const q = base + b * (k + 1) + a;
              mesh.indices.push(q, q + k + 1, q + k + 2, q, q + k + 2, q + 1);
            }
          if (rocky) mesh.quads.rock++;
          else mesh.quads.top++;
        }
    }
  return mesh;
}

export interface WaterMesh {
  positions: number[];
  uvs: number[];
  flows: number[];
  depths: number[];
  seas: number[];
  indices: number[];
}

export function buildWater(
  area: Pick<AreaData, 'width' | 'height' | 'terrain' | 'heights' | 'objects'> & Partial<Pick<AreaData, 'field' | 'flow' | 'sea'>>,
  margin = 0,
  field: FlowField = flowField(area),
  region?: TileRegion,
): WaterMesh {
  const mesh: WaterMesh = { positions: [], uvs: [], flows: [], depths: [], seas: [], indices: [] };
  const push = (x: number, y: number, z: number, flow: { x: number; z: number }, depth: number = WATER.look.range) => {
    mesh.positions.push(x, y, z);
    mesh.uvs.push(x, -z);
    mesh.flows.push(flow.x, flow.z);
    mesh.depths.push(depth);
    mesh.seas.push(seaAt(area, x, z) > 0 ? 1 : 0);
  };
  if (margin > 0)
    for (const e of riverExits(area)) {
      const r = exitRect(e, area, margin);
      const inner = (n: number, lo: number, span: number) => Math.min(lo + span - 0.5, Math.max(lo + 0.5, n));
      const alongX = e.side === 'w' || e.side === 'e';
      const count = Math.max(1, Math.ceil((alongX ? r.w : r.d) / GRAPHICS.meshStep));
      const across = Math.max(1, Math.ceil((alongX ? r.d : r.w) * WATER.look.subdiv));
      const base = mesh.positions.length / 3;
      for (let k = 0; k <= count; k++)
        for (let a = 0; a <= across; a++) {
          const cx = alongX ? r.x + (r.w * k) / count : r.x + (r.w * a) / across;
          const cz = alongX ? r.z + (r.d * a) / across : r.z + (r.d * k) / count;
          const reach = WATER.look.exitProbe;
          const ex = e.side === 'w' ? reach : e.side === 'e' ? area.width - reach : Math.min(area.width - 0.01, Math.max(0.01, cx));
          const ez = e.side === 'n' ? reach : e.side === 's' ? area.height - reach : Math.min(area.height - 0.01, Math.max(0.01, cz));
          push(cx, WATER.surface, cz, flowAt(field, inner(cx, r.x, r.w), inner(cz, r.z, r.d)), WATER.surface - elevation(area, ex, ez));
        }
      for (let k = 0; k < count; k++)
        for (let a = 0; a < across; a++) {
          const p = base + k * (across + 1) + a;
          const q = p + across + 1;
          if (alongX) mesh.indices.push(p, p + 1, q + 1, p, q + 1, q);
          else mesh.indices.push(p, q, q + 1, p, q + 1, p + 1);
        }
    }
  const surfaceOf = (x: number, y: number) => (area.heights[tileIndex(area, x, y)] ?? 0) * HEIGHT_STEP + WATER.surface;
  const isWater = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < area.width && y < area.height && wetTile(area.terrain, tileIndex(area, x, y));
  const r = clampRegion(area, region);
  const n = WATER.look.subdiv;
  const overhangs = (x: number, y: number, px: number, pz: number): boolean => {
    const level = area.heights[tileIndex(area, x, y)] ?? 0;
    return [Math.ceil(px) - 1, Math.floor(px)].some((tx) =>
      [Math.ceil(pz) - 1, Math.floor(pz)].some(
        (ty) => tx >= 0 && ty >= 0 && tx < area.width && ty < area.height && (area.heights[tileIndex(area, tx, ty)] ?? 0) < level,
      ),
    );
  };
  const uniform = (x: number, y: number, surface: number): readonly number[] | null => {
    if (!isWater(x, y) || seaAt(area, x, y) < WORLD_VECTOR.coast.reach || surfaceOf(x, y) !== surface) return null;
    let first: number[] | null = null;
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const px = x + i / n;
        const pz = y + j / n;
        const f = smoothFlow(field, px, pz);
        const v = [f.x, f.z, surface - elevation(area, px, pz), seaAt(area, px, pz) > 0 ? 1 : 0];
        if (!first) first = v;
        else if (v.some((a, k) => a !== first?.[k])) return null;
      }
    return first;
  };
  const same = (a: readonly number[], b: readonly number[] | null) => b !== null && a.every((v, k) => v === b[k]);
  for (let y = r.y0; y < r.y1; y++)
    for (let x = r.x0; x < r.x1; x++) {
      const open = isWater(x, y) ? uniform(x, y, surfaceOf(x, y)) : null;
      if (open) {
        const surface = surfaceOf(x, y);
        let end = x + 1;
        while (end < r.x1 && same(open, uniform(end, y, surface))) end++;
        const [fx = 0, fz = 0, depth = 0] = open;
        const base = mesh.positions.length / 3;
        for (const [px, pz] of [
          [x, y],
          [end, y],
          [x, y + 1],
          [end, y + 1],
        ] as const)
          push(px, surface, pz, { x: fx, z: fz }, depth);
        mesh.indices.push(base, base + 2, base + 3, base, base + 3, base + 1);
        x = end - 1;
        continue;
      }
      let surface: number | null = isWater(x, y) ? surfaceOf(x, y) : null;
      if (surface === null && area.field)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if (isWater(x + dx, y + dy) && area.heights[tileIndex(area, x + dx, y + dy)] === area.heights[tileIndex(area, x, y)])
              surface = Math.max(surface ?? -Infinity, surfaceOf(x + dx, y + dy));
      if (surface === null) continue;
      const bank = !isWater(x, y);
      const loose = new Set<number>();
      const base = mesh.positions.length / 3;
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const px = x + i / n;
          const pz = y + j / n;
          if (bank && overhangs(x, y, px, pz)) loose.add(mesh.positions.length / 3);
          push(px, surface, pz, smoothFlow(field, px, pz), surface - elevation(area, px, pz));
        }
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a = base + j * (n + 1) + i;
          const b = a + n + 1;
          if (loose.size > 0 && [a, a + 1, b, b + 1].some((v) => loose.has(v))) continue;
          mesh.indices.push(a, b, b + 1, a, b + 1, a + 1);
        }
    }
  return mesh;
}

const edgeGap = (area: Pick<AreaData, 'width' | 'height'>, x: number, z: number): number =>
  Math.max(0, Math.min(x, z, area.width - x, area.height - z));

export const horizonInSight = (area: Pick<AreaData, 'width' | 'height'>, x: number, z: number, far: number): boolean =>
  edgeGap(area, x, z) < far + WATER.look.sea.spare;

export function buildHorizon(
  area: Pick<AreaData, 'width' | 'height'>,
  rules: { horizon: number; fine: number; cell: number; coarse: number; depth: number } = WATER.look.sea,
): WaterMesh {
  const mesh: WaterMesh = { positions: [], uvs: [], flows: [], depths: [], seas: [], indices: [] };
  const axis = (size: number) => {
    const out = new Set<number>([0, size, -rules.horizon, size + rules.horizon]);
    for (let v = -rules.fine; v <= size + rules.fine; v += rules.cell) out.add(v);
    for (let v = rules.fine + rules.coarse; v < rules.horizon; v += rules.coarse) out.add(-v).add(size + v);
    return [...out].sort((a, b) => a - b);
  };
  const xs = axis(area.width);
  const zs = axis(area.height);
  const y = WATER.surface;
  for (const z of zs)
    for (const x of xs) {
      mesh.positions.push(x, y, z);
      mesh.uvs.push(x, -z);
      mesh.flows.push(0, 0);
      mesh.depths.push(rules.depth);
      mesh.seas.push(0);
    }
  const n = xs.length;
  for (let j = 0; j + 1 < zs.length; j++)
    for (let i = 0; i + 1 < n; i++) {
      const cx = ((xs[i] ?? 0) + (xs[i + 1] ?? 0)) / 2;
      const cz = ((zs[j] ?? 0) + (zs[j + 1] ?? 0)) / 2;
      if (cx > 0 && cx < area.width && cz > 0 && cz < area.height) continue;
      const a = j * n + i;
      const b = a + n;
      mesh.indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  return mesh;
}
