import { GRASS, WORLD_SKIRT } from '../../config/world';
import { heightAt, type Heightfield } from '../map/height';
import type { AreaData, Rect } from '../map/logic';
import { roadLayout } from '../road/logic';
import { cellOf, type Cells } from '../map/pages';
import { farmAt, kindAt } from '../map/tiles';

export type GrassArea = Pick<AreaData, 'width' | 'height' | 'terrain' | 'heights' | 'objects' | 'farmable'> &
  Partial<Pick<AreaData, 'field' | 'splat' | 'settings'>>;

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function splatWeight(layers: ReadonlySet<number>, splat: Cells<Uint8Array>, hf: Heightfield, i: number, j: number): number {
  const ci = Math.min(hf.cols, Math.max(0, i));
  const cj = Math.min(hf.rows, Math.max(0, j));
  const at = (k: number) => cellOf(splat, hf.cols + 1, 3, ci, cj, k);
  const w = at(2) / 255;
  return (layers.has(at(0)) ? 1 - w : 0) + (layers.has(at(1)) ? w : 0);
}

function tileWeight(terrains: ReadonlySet<string>, area: GrassArea, tx: number, ty: number): number {
  const x = Math.min(area.width - 1, Math.max(0, tx));
  const y = Math.min(area.height - 1, Math.max(0, ty));
  const i = y * area.width + x;
  return terrains.has(kindAt(area.terrain, i) ?? '') && !farmAt(area.farmable, i) ? 1 : 0;
}

const bilinear = (sample: (i: number, j: number) => number, fx: number, fz: number): number => {
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const u = fx - i;
  const v = fz - j;
  return (sample(i, j) * (1 - u) + sample(i + 1, j) * u) * (1 - v) + (sample(i, j + 1) * (1 - u) + sample(i + 1, j + 1) * u) * v;
};

const farmableAt = (area: GrassArea, x: number, z: number): boolean =>
  x >= 0 && z >= 0 && x < area.width && z < area.height && farmAt(area.farmable, Math.floor(z) * area.width + Math.floor(x));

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

export function clearings(
  area: Pick<AreaData, 'objects' | 'width' | 'height'>,
  rules: Omit<typeof GRASS.clear, 'margin'> & { margin: number } = GRASS.clear,
): Rect[] {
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

export const visibleCount = (total: number, density: number): number => Math.min(total, Math.ceil(total * clamp01(density)));

export const distanceKeep = (distance: number, lod: typeof GRASS.lod = GRASS.lod): number =>
  1 - smoothstep(lod.near, lod.far, distance) * (1 - lod.keep);

export const farKeep = (distance: number, far: number, lod: typeof GRASS.lod = GRASS.lod): number =>
  1 - smoothstep(lod.near, lod.far, distance) * (1 - far);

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
