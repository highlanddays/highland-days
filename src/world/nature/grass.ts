import { GROUND_LAYERS } from '../../config/ground';
import { GRASS, WORLD_EDGE, WORLD_SKIRT } from '../../config/world';
import { heightAt, valueNoise, type Heightfield } from '../map/height';
import { heightfieldOf, type AreaData, type Rect } from '../map/logic';
import { edgeLines, edgeShape, type EdgeShape } from '../map/skirt';
import { tileHash } from '../map/terrain';
import { roadLayout } from '../road/logic';

export interface GrassClump {
  x: number;
  y: number;
  z: number;
  turn: number;
  width: number;
  height: number;
  blades: number;
  tint: number;
  dry: number;
  phase: number;
  rank: number;
}

export interface GrassBlock {
  key: string;
  clumps: GrassClump[];
}

export type GrassArea = Pick<AreaData, 'width' | 'height' | 'terrain' | 'heights' | 'objects' | 'farmable'> &
  Partial<Pick<AreaData, 'field' | 'splat' | 'settings' | 'tileset'>>;

const GRASSY = new Set<number>([GROUND_LAYERS.indexOf('grass'), GROUND_LAYERS.indexOf('grass_flowers')]);
const GRASSY_TERRAIN = new Set(['grass', 'grass_flowers']);

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function splatWeight(layers: ReadonlySet<number>, splat: Uint8Array, hf: Heightfield, i: number, j: number): number {
  const ci = Math.min(hf.cols, Math.max(0, i));
  const cj = Math.min(hf.rows, Math.max(0, j));
  const k = (cj * (hf.cols + 1) + ci) * 3;
  const w = (splat[k + 2] ?? 0) / 255;
  return (layers.has(splat[k] ?? -1) ? 1 - w : 0) + (layers.has(splat[k + 1] ?? -1) ? w : 0);
}

function tileWeight(terrains: ReadonlySet<string>, area: GrassArea, tx: number, ty: number): number {
  const x = Math.min(area.width - 1, Math.max(0, tx));
  const y = Math.min(area.height - 1, Math.max(0, ty));
  const i = y * area.width + x;
  return terrains.has(area.terrain[i] ?? '') && area.farmable[i] !== true ? 1 : 0;
}

const bilinear = (sample: (i: number, j: number) => number, fx: number, fz: number): number => {
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const u = fx - i;
  const v = fz - j;
  return (sample(i, j) * (1 - u) + sample(i + 1, j) * u) * (1 - v) + (sample(i, j + 1) * (1 - u) + sample(i + 1, j + 1) * u) * v;
};

const farmableAt = (area: GrassArea, x: number, z: number): boolean =>
  x >= 0 && z >= 0 && x < area.width && z < area.height && area.farmable[Math.floor(z) * area.width + Math.floor(x)] === true;

export function nearField(area: GrassArea, x: number, z: number, margin: number = GRASS.fieldMargin): boolean {
  for (const dz of [-margin, 0, margin]) for (const dx of [-margin, 0, margin]) if (farmableAt(area, x + dx, z + dz)) return true;
  return false;
}

export function layerWeight(
  area: GrassArea,
  x: number,
  z: number,
  layers: ReadonlySet<number>,
  terrains: ReadonlySet<string>,
  margin: number = GRASS.fieldMargin,
): number {
  if (nearField(area, x, z, margin)) return 0;
  const { splat, field } = area;
  if (splat && field) return bilinear((i, j) => splatWeight(layers, splat, field, i, j), x / field.cell, z / field.cell);
  return bilinear((i, j) => tileWeight(terrains, area, i, j), x - 0.5, z - 0.5);
}

export const grassWeight = (area: GrassArea, x: number, z: number): number => layerWeight(area, x, z, GRASSY, GRASSY_TERRAIN);

export function slopeAt(hf: Heightfield, x: number, z: number): number {
  const e = hf.cell * 0.5;
  const dx = heightAt(hf, x + e, z) - heightAt(hf, x - e, z);
  const dz = heightAt(hf, x, z + e) - heightAt(hf, x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

function roadClearing(area: Pick<AreaData, 'width' | 'height'>, o: AreaData['objects'][number]): Rect[] {
  const l = roadLayout(o, {
    sidewalk: typeof o.props.sidewalk === 'number' ? o.props.sidewalk : 0,
    markings: false,
    curb: o.props.curb !== false,
    bounds: { width: area.width, height: area.height },
    extend: WORLD_SKIRT,
  });
  return [l.surface, ...l.curbs, ...l.walks];
}

export function clearings(area: Pick<AreaData, 'objects' | 'width' | 'height'>, rules: typeof GRASS.clear = GRASS.clear): Rect[] {
  const kinds = rules.kinds as readonly string[];
  const keep = rules.props as readonly string[];
  return area.objects
    .flatMap((o) =>
      o.kind === 'road'
        ? roadClearing(area, o)
        : kinds.includes(o.kind) || (o.kind === 'prop' && !keep.includes(String(o.props.model)))
          ? [o]
          : [],
    )
    .map((o) => ({ x: o.x - rules.margin, y: o.y - rules.margin, w: o.w + rules.margin * 2, h: o.h + rules.margin * 2 }));
}

export const inRect = (r: Rect, x: number, z: number) => x >= r.x && x < r.x + r.w && z >= r.y && z < r.y + r.h;

export function lushAt(x: number, z: number, rules: Pick<typeof GRASS, 'patch'> = GRASS): number {
  const { size, seed, detail } = rules.patch;
  const n = valueNoise(x / size, z / size, seed) * 0.7 + valueNoise(x / detail, z / detail, seed + 3) * 0.3;
  return smoothstep(-0.35, 0.45, n);
}

function bracket(lines: readonly number[], v: number): [number, number, number] {
  let lo = 0;
  let hi = lines.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((lines[mid] ?? 0) <= v) lo = mid;
    else hi = mid - 1;
  }
  const k = lo;
  const a = lines[k] ?? 0;
  const b = lines[k + 1] ?? a + 1;
  return [k, k + 1, (v - a) / (b - a)];
}

export function skirtGround(area: Pick<AreaData, 'width' | 'height'>, shape: EdgeShape, cell: number): (x: number, z: number) => number {
  const { xs, zs } = edgeLines(area.width, area.height, cell);
  const corners = new Map<number, number>();
  const h = (a: number, b: number) => {
    const key = b * xs.length + a;
    let y = corners.get(key);
    if (y === undefined) {
      y = shape.height(xs[a] ?? 0, zs[b] ?? 0);
      corners.set(key, y);
    }
    return y;
  };
  return (x, z) => {
    const [a0, a1, u] = bracket(xs, x);
    const [b0, b1, v] = bracket(zs, z);
    return (h(a0, b0) * (1 - u) + h(a1, b0) * u) * (1 - v) + (h(a0, b1) * (1 - u) + h(a1, b1) * u) * v;
  };
}

export function outerWeight(area: GrassArea, shape: EdgeShape, x: number, z: number): number {
  if (shape.surface(x, z) !== null) return 0;
  const p = shape.project(x, z);
  const inner = grassWeight(area, Math.min(area.width - 0.01, p.x), Math.min(area.height - 0.01, p.z));
  return inner + (1 - inner) * smoothstep(WORLD_EDGE.blend[0], WORLD_EDGE.blend[1], p.d);
}

export function scatterGrass(area: AreaData, blocked: (x: number, z: number) => boolean, rules: typeof GRASS = GRASS): GrassClump[] {
  if (area.settings.interior === true) return [];
  const hf = heightfieldOf(area);
  const shape = edgeShape(area);
  const skirt = skirtGround(area, shape, hf.cell);
  const clear = clearings(area, rules.clear);
  const out: GrassClump[] = [];
  const from = -Math.ceil(rules.reach / rules.step);
  const cols = Math.floor((area.width + rules.reach) / rules.step);
  const rows = Math.floor((area.height + rules.reach) / rules.step);
  for (let j = from; j < rows; j++)
    for (let i = from; i < cols; i++) {
      const x = (i + 0.15 + tileHash(i, j, 51) * 0.7) * rules.step;
      const z = (j + 0.15 + tileHash(i, j, 52) * 0.7) * rules.step;
      const lush = lushAt(x, z, rules);
      const ceiling = rules.accept.sparse + (rules.accept.lush - rules.accept.sparse) * lush;
      const roll = tileHash(i, j, 53);
      if (roll >= ceiling) continue;
      const outside = x < 0 || z < 0 || x >= area.width || z >= area.height;
      const weight = outside ? outerWeight(area, shape, x, z) : grassWeight(area, x, z);
      if (weight < rules.minWeight || roll >= ceiling * smoothstep(rules.minWeight, 1, weight) || clear.some((r) => inRect(r, x, z)))
        continue;
      if (!outside && (blocked(x, z) || slopeAt(hf, x, z) > rules.steep)) continue;
      const tall = clamp01(lush * 0.8 + tileHash(i, j, 54) * 0.35);
      out.push({
        x,
        y: outside ? skirt(x, z) - rules.sink : heightAt(hf, x, z),
        z,
        turn: tileHash(i, j, 55) * Math.PI * 2,
        width: rules.width[0] + (rules.width[1] - rules.width[0]) * tileHash(i, j, 56),
        height: (rules.height.short + (rules.height.tall - rules.height.short) * tall) * smoothstep(rules.minWeight, 0.8, weight),
        blades: rules.blades.short + (rules.blades.full - rules.blades.short) * clamp01(lush + tileHash(i, j, 57) * 0.4),
        tint: tileHash(i, j, 58) * 2 - 1,
        dry: clamp01((1 - lush) * tileHash(i, j, 59) * 1.4 - 0.4),
        phase: tileHash(i, j, 60) * Math.PI * 2,
        rank: tileHash(i, j, 61),
      });
    }
  return out;
}

export function grassBlocks(clumps: readonly GrassClump[], size: number = GRASS.block): GrassBlock[] {
  const map = new Map<string, GrassClump[]>();
  for (const c of clumps) {
    const key = `${String(Math.floor(c.x / size))},${String(Math.floor(c.z / size))}`;
    const list = map.get(key);
    if (list) list.push(c);
    else map.set(key, [c]);
  }
  return [...map.entries()].map(([key, list]) => ({ key, clumps: list.sort((a, b) => a.rank - b.rank) }));
}

export const visibleCount = (total: number, density: number): number => Math.min(total, Math.ceil(total * clamp01(density)));

export const distanceKeep = (distance: number, lod: typeof GRASS.lod = GRASS.lod): number =>
  1 - smoothstep(lod.near, lod.far, distance) * (1 - lod.keep);

export interface Actor {
  x: number;
  z: number;
}

export function grassSway(
  root: Actor,
  phase: number,
  time: number,
  actors: readonly Actor[],
  rules: Pick<typeof GRASS, 'wind' | 'part'> = GRASS,
): { x: number; z: number; sink: number } {
  const { dir, wave, speed, amp, gust } = rules.wind;
  const along = root.x * dir[0] + root.z * dir[1];
  const g = Math.sin(along * gust.size - time * gust.speed) * 0.5 + 0.5;
  const s = Math.sin(along * wave - time * speed + phase) * amp + g * gust.amp;
  let ax = 0;
  let az = 0;
  let sink = 0;
  for (const a of actors) {
    const dx = root.x - a.x;
    const dz = root.z - a.z;
    const d = Math.hypot(dx, dz);
    const k = 1 - smoothstep(rules.part.core, rules.part.radius, d);
    if (d > 1e-4) {
      ax += (dx / d) * k;
      az += (dz / d) * k;
    }
    sink = Math.max(sink, k);
  }
  return { x: dir[0] * s + ax * rules.part.push, z: dir[1] * s + az * rules.part.push, sink: sink * rules.part.sink };
}
