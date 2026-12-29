import { GROUND, GROUND_LAYERS, type GroundLayer } from '../../config/ground';
import { HEIGHT_STEP } from '../../config/world';
import { kindAt, type TerrainTiles } from './tiles';

export interface BlendArea {
  width: number;
  height: number;
  terrain: TerrainTiles;
  level: (x: number, y: number) => number;
}

export interface QuadBlend {
  layers: [number, number, number, number];
  weights: [number, number, number, number][];
}

const ORGANIC = new Set<string>(GROUND.organic);

export const layerIndex = (terrain: string | undefined): number => {
  const i = GROUND_LAYERS.indexOf((terrain ?? 'grass') as GroundLayer);
  return i < 0 ? 0 : i;
};

export function cornerMix(area: BlendArea, tx: number, ty: number, cx: number, cy: number): Map<number, number> {
  const self = kindAt(area.terrain, ty * area.width + tx);
  const mix = new Map<number, number>();
  if (!ORGANIC.has(self ?? '')) return mix.set(layerIndex(self), 1);
  const level = area.level(tx, ty);
  let total = 0;
  for (const [nx, ny] of [
    [cx - 1, cy - 1],
    [cx, cy - 1],
    [cx - 1, cy],
    [cx, cy],
  ] as const) {
    if (nx < 0 || ny < 0 || nx >= area.width || ny >= area.height) continue;
    const t = kindAt(area.terrain, ny * area.width + nx);
    if (!ORGANIC.has(t ?? '') || Math.abs(area.level(nx, ny) - level) >= HEIGHT_STEP) continue;
    const i = layerIndex(t);
    mix.set(i, (mix.get(i) ?? 0) + 1);
    total++;
  }
  if (total === 0) return new Map([[layerIndex(self), 1]]);
  for (const [k, v] of mix) mix.set(k, v / total);
  return mix;
}

export function quadBlend(corners: Map<number, number>[], self: number): QuadBlend {
  const totals = new Map<number, number>([[self, 1e-3]]);
  for (const c of corners) for (const [k, v] of c) totals.set(k, (totals.get(k) ?? 0) + v);
  const picked = [...totals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 4)
    .map(([k]) => k);
  while (picked.length < 4) picked.push(picked[0] ?? self);
  const layers = picked as [number, number, number, number];
  const unique = layers.map((l, i) => layers.indexOf(l) === i);
  const weights = corners.map((c) => {
    const w = layers.map((l, i) => (unique[i] ? (c.get(l) ?? 0) : 0)) as [number, number, number, number];
    const sum = w[0] + w[1] + w[2] + w[3];
    return sum > 0 ? (w.map((x) => x / sum) as [number, number, number, number]) : ([1, 0, 0, 0] as [number, number, number, number]);
  });
  return { layers, weights };
}

export const solidBlend = (layer: number, count: number): QuadBlend => ({
  layers: [layer, layer, layer, layer],
  weights: Array.from({ length: count }, () => [1, 0, 0, 0] as [number, number, number, number]),
});
