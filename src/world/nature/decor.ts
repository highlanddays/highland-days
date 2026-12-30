import { GROUND_LAYERS } from '../../config/ground';
import { FLOWERS, GRASS, LILIES, REEDS, ROCKS } from '../../config/world';
import { heightAt, valueNoise, type Heightfield } from '../map/height';
import { heightfieldOf, seaAt, type AreaData } from '../map/logic';
import { tileHash } from '../map/terrain';
import { flowField, flowIndex, type FlowField } from '../water/flow';
import { isWaterTile, waterSurface } from '../water/logic';
import { clamp01, clearings, inRect, layerWeight, nearField, slopeAt, smoothstep, type GrassArea } from './grass';
import { kindAt } from '../map/tiles';

export interface Region {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export const inRegion = (r: Region | undefined, x: number, z: number): boolean => !r || (x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1);

const cells = (n: number, step: number, lo?: number, hi?: number): [number, number] => [
  lo === undefined ? 0 : Math.max(0, Math.floor(lo / step) - 1),
  hi === undefined ? n : Math.min(n, Math.ceil(hi / step) + 1),
];

export type FlowerColor = keyof typeof FLOWERS.colors;

export const FLOWER_COLORS = Object.keys(FLOWERS.colors) as FlowerColor[];

export interface Flower {
  x: number;
  y: number;
  z: number;
  turn: number;
  height: number;
  size: number;
  color: FlowerColor;
  phase: number;
  rank: number;
  manual: boolean;
}

export interface Rock {
  x: number;
  y: number;
  z: number;
  turn: number;
  size: number;
  squash: number;
  tint: number;
  foot: boolean;
  manual: boolean;
}

type DecorArea = GrassArea & Pick<AreaData, 'settings'> & Partial<Pick<AreaData, 'sea' | 'collisions'>>;

type Widen<T> = {
  [K in keyof T]: T[K] extends number
    ? number
    : T[K] extends readonly [number, number]
      ? readonly [number, number]
      : T[K] extends object
        ? Widen<T[K]>
        : T[K];
};

export type FlowerRules = Widen<typeof FLOWERS>;
export type RockRules = Widen<typeof ROCKS>;
export type ReedRules = Widen<typeof REEDS>;
export type LilyRules = Widen<typeof LILIES>;

export interface Reed {
  x: number;
  y: number;
  z: number;
  turn: number;
  height: number;
  size: number;
  phase: number;
  rank: number;
  manual: boolean;
}

export interface Lily {
  x: number;
  y: number;
  z: number;
  turn: number;
  size: number;
  bloom: boolean;
  manual: boolean;
}

const FLOWERY = new Set<number>([GROUND_LAYERS.indexOf('grass_flowers')]);
const FLOWERY_TERRAIN = new Set(['grass_flowers']);
const GRASSY_ROCK = new Set<number>([GROUND_LAYERS.indexOf('grass'), GROUND_LAYERS.indexOf('grass_flowers')]);
const GRASSY_ROCK_TERRAIN = new Set(['grass', 'grass_flowers']);
const TRODDEN = new Set<string>(REEDS.trodden.layers);
const TRODDEN_LAYERS = new Set<number>(REEDS.trodden.layers.map((l) => GROUND_LAYERS.indexOf(l)));

export const trodden = (area: DecorArea, x: number, z: number, rules: Pick<ReedRules, 'trodden'> = REEDS): boolean =>
  layerWeight(area, x, z, TRODDEN_LAYERS, TRODDEN, 0) > rules.trodden.max;

const lerp = (range: readonly [number, number], t: number) => range[0] + (range[1] - range[0]) * t;

export const flowerWeight = (area: DecorArea, x: number, z: number, rules: FlowerRules = FLOWERS): number =>
  layerWeight(area, x, z, FLOWERY, FLOWERY_TERRAIN, rules.fieldMargin);

export function flowerColor(x: number, z: number, roll: number, rules: FlowerRules = FLOWERS): FlowerColor {
  const n = FLOWER_COLORS.length;
  const patch = clamp01(valueNoise(x / rules.patch.size, z / rules.patch.size, rules.patch.seed) * 0.5 + 0.5);
  const pick = roll < rules.patch.mix ? Math.floor((roll / rules.patch.mix) * n) : Math.floor(patch * n);
  return FLOWER_COLORS[Math.min(n - 1, pick)] ?? 'putih';
}

const isColor = (v: unknown): v is FlowerColor => typeof v === 'string' && (FLOWER_COLORS as string[]).includes(v);

const manual = (area: DecorArea, type: string) =>
  area.objects.filter((o) => o.kind === 'decor' && o.props.type === type).map((o) => ({ o, x: o.x + o.w / 2, z: o.y + o.h / 2 }));

const scaleOf = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 1);

export function scatterFlowers(
  area: DecorArea,
  blocked: (x: number, z: number) => boolean,
  rules: FlowerRules = FLOWERS,
  region?: Region,
): Flower[] {
  if (area.settings.interior === true) return [];
  const hf = heightfieldOf(area);
  const clear = clearings(area, GRASS.clear);
  const out: Flower[] = [];
  const [i0, i1] = cells(Math.floor(area.width / rules.step), rules.step, region?.x0, region?.x1);
  const [j0, j1] = cells(Math.floor(area.height / rules.step), rules.step, region?.z0, region?.z1);
  for (let j = j0; j < j1; j++)
    for (let i = i0; i < i1; i++) {
      const roll = tileHash(i, j, 71);
      if (roll >= rules.density) continue;
      const x = (i + 0.15 + tileHash(i, j, 72) * 0.7) * rules.step;
      const z = (j + 0.15 + tileHash(i, j, 73) * 0.7) * rules.step;
      const weight = flowerWeight(area, x, z, rules);
      if (weight < rules.minWeight || roll >= rules.density * smoothstep(rules.minWeight, 1, weight)) continue;
      if (clear.some((r) => inRect(r, x, z)) || blocked(x, z) || slopeAt(hf, x, z) > GRASS.steep) continue;
      out.push({
        x,
        y: heightAt(hf, x, z),
        z,
        turn: tileHash(i, j, 74) * Math.PI * 2,
        height: lerp(rules.height, tileHash(i, j, 75)),
        size: lerp(rules.size, tileHash(i, j, 76)),
        color: flowerColor(x, z, tileHash(i, j, 77), rules),
        phase: tileHash(i, j, 78) * Math.PI * 2,
        rank: tileHash(i, j, 79),
        manual: false,
      });
    }
  for (const { o, x, z } of manual(area, 'flower')) {
    const k = scaleOf(o.props.scale);
    out.push({
      x,
      y: heightAt(hf, x, z),
      z,
      turn: tileHash(Math.round(x * 8), Math.round(z * 8), 74) * Math.PI * 2,
      height: lerp(rules.height, 0.5) * k,
      size: k,
      color: isColor(o.props.color) ? o.props.color : flowerColor(x, z, 0, rules),
      phase: tileHash(Math.round(x * 8), Math.round(z * 8), 78) * Math.PI * 2,
      rank: 0,
      manual: true,
    });
  }
  return out.filter((p) => inRegion(region, p.x, p.z));
}

export function cliffFoot(hf: Heightfield, x: number, z: number, rules: RockRules = ROCKS): boolean {
  if (slopeAt(hf, x, z) > rules.flat) return false;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    if (slopeAt(hf, x + Math.cos(a) * rules.reach, z + Math.sin(a) * rules.reach) > rules.cliff) return true;
  }
  return false;
}

const terrainAt = (area: DecorArea, x: number, z: number) =>
  kindAt(
    area.terrain,
    Math.min(area.height - 1, Math.max(0, Math.floor(z))) * area.width + Math.min(area.width - 1, Math.max(0, Math.floor(x))),
  );

export function scatterRocks(
  area: DecorArea,
  blocked: (x: number, z: number) => boolean,
  rules: RockRules = ROCKS,
  region?: Region,
): Rock[] {
  if (area.settings.interior === true) return [];
  const hf = heightfieldOf(area);
  const clear = clearings(area, GRASS.clear);
  const out: Rock[] = [];
  const [i0, i1] = cells(Math.floor(area.width / rules.step), rules.step, region?.x0, region?.x1);
  const [j0, j1] = cells(Math.floor(area.height / rules.step), rules.step, region?.z0, region?.z1);
  for (let j = j0; j < j1; j++)
    for (let i = i0; i < i1; i++) {
      const roll = tileHash(i, j, 91);
      if (roll >= Math.max(rules.foot, rules.meadow)) continue;
      const x = (i + 0.2 + tileHash(i, j, 92) * 0.6) * rules.step;
      const z = (j + 0.2 + tileHash(i, j, 93) * 0.6) * rules.step;
      if (terrainAt(area, x, z) === 'water' || nearField(area, x, z, 0.3) || clear.some((r) => inRect(r, x, z)) || blocked(x, z)) continue;
      const foot = cliffFoot(hf, x, z, rules);
      const chance = foot ? rules.foot : rules.meadow * layerWeight(area, x, z, GRASSY_ROCK, GRASSY_ROCK_TERRAIN);
      if (roll >= chance || (!foot && slopeAt(hf, x, z) > rules.flat)) continue;
      out.push({
        x,
        y: heightAt(hf, x, z),
        z,
        turn: tileHash(i, j, 94) * Math.PI * 2,
        size: lerp(foot ? rules.size.foot : rules.size.meadow, tileHash(i, j, 95)),
        squash: lerp(rules.squash, tileHash(i, j, 96)),
        tint: tileHash(i, j, 97) * 2 - 1,
        foot,
        manual: false,
      });
    }
  for (const { o, x, z } of manual(area, 'rock'))
    out.push({
      x,
      y: heightAt(hf, x, z),
      z,
      turn: tileHash(Math.round(x * 8), Math.round(z * 8), 94) * Math.PI * 2,
      size: lerp(rules.size.foot, 0.5) * scaleOf(o.props.scale),
      squash: lerp(rules.squash, 0.5),
      tint: 0,
      foot: false,
      manual: true,
    });
  return out.filter((p) => inRegion(region, p.x, p.z));
}

export function decorBlocks<T extends { x: number; z: number }>(
  items: readonly T[],
  size: number = GRASS.block,
): { key: string; items: T[] }[] {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const key = `${String(Math.floor(it.x / size))},${String(Math.floor(it.z / size))}`;
    const list = map.get(key);
    if (list) list.push(it);
    else map.set(key, [it]);
  }
  return [...map.entries()].map(([key, list]) => ({ key, items: list }));
}

const RING8 = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)] as const);

const wetAt = (area: DecorArea, x: number, z: number) => isWaterTile(area, Math.floor(x), Math.floor(z));

export const nearSea = (area: DecorArea, x: number, z: number, reach: number): boolean =>
  seaAt(area, x, z) > 0 || RING8.some(([cx, cz]) => seaAt(area, x + cx * reach, z + cz * reach) > 0);

export function waterLevelNear(area: DecorArea, x: number, z: number, search: number = REEDS.search): number | null {
  if (wetAt(area, x, z)) return waterSurface(area, x, z);
  for (const r of [search / 3, (search * 2) / 3, search])
    for (const [cx, cz] of RING8) if (wetAt(area, x + cx * r, z + cz * r)) return waterSurface(area, x + cx * r, z + cz * r);
  return null;
}

export function waterDepth(area: DecorArea, x: number, z: number, search: number = REEDS.search): number | null {
  const level = waterLevelNear(area, x, z, search);
  if (level === null) return null;
  const depth = level - heightAt(heightfieldOf(area), x, z);
  return wetAt(area, x, z) && !area.field ? Math.max(depth, 0.05) : depth;
}

const patchOn = (x: number, z: number, p: { size: number; seed: number; cut: number }) =>
  valueNoise(x / p.size, z / p.size, p.seed) * 0.5 + 0.5 > p.cut;

export const obstacle = (area: Partial<Pick<AreaData, 'collisions'>>, x: number, z: number, margin = 0): boolean =>
  (area.collisions ?? []).some((r) => inRect({ x: r.x - margin, y: r.y - margin, w: r.w + margin * 2, h: r.h + margin * 2 }, x, z));

export function nearShore(
  area: DecorArea,
  x: number,
  z: number,
  rules: Pick<ReedRules, 'dry' | 'wet' | 'search' | 'band'> = REEDS,
): boolean {
  if (area.field) {
    const depth = waterDepth(area, x, z, rules.search);
    return depth !== null && depth >= rules.dry && depth <= rules.wet;
  }
  return !wetAt(area, x, z) && RING8.some(([cx, cz]) => wetAt(area, x + cx * rules.band, z + cz * rules.band));
}

const springAround = (area: DecorArea, margin: number) => {
  const springs = area.objects.filter((o) => o.kind === 'spring');
  return (x: number, z: number) => springs.some((o) => Math.hypot(x - o.x, z - o.y) < Number(o.props.radius) + margin);
};

export function scatterReeds(
  area: DecorArea,
  blocked: (x: number, z: number) => boolean,
  rules: ReedRules = REEDS,
  region?: Region,
): Reed[] {
  if (area.settings.interior === true) return [];
  const hf = heightfieldOf(area);
  const clear = clearings(area, { ...GRASS.clear, margin: rules.clear });
  const hot = springAround(area, 3);
  const out: Reed[] = [];
  const [i0, i1] = cells(Math.floor(area.width / rules.step), rules.step, region?.x0, region?.x1);
  const [j0, j1] = cells(Math.floor(area.height / rules.step), rules.step, region?.z0, region?.z1);
  for (let j = j0; j < j1; j++)
    for (let i = i0; i < i1; i++) {
      if (tileHash(i, j, 101) >= rules.density) continue;
      const x = (i + 0.15 + tileHash(i, j, 102) * 0.7) * rules.step;
      const z = (j + 0.15 + tileHash(i, j, 103) * 0.7) * rules.step;
      if (!patchOn(x, z, rules.patch) || !nearShore(area, x, z, rules) || nearSea(area, x, z, rules.search) || hot(x, z)) continue;
      if (
        nearField(area, x, z, 0.3) ||
        clear.some((r) => inRect(r, x, z)) ||
        blocked(x, z) ||
        obstacle(area, x, z, rules.clear) ||
        trodden(area, x, z, rules)
      )
        continue;
      out.push({
        x,
        y: heightAt(hf, x, z),
        z,
        turn: tileHash(i, j, 104) * Math.PI * 2,
        height: lerp(rules.height, tileHash(i, j, 105)),
        size: lerp(rules.size, tileHash(i, j, 106)),
        phase: tileHash(i, j, 107) * Math.PI * 2,
        rank: tileHash(i, j, 108),
        manual: false,
      });
    }
  for (const { o, x, z } of manual(area, 'reed')) {
    const k = scaleOf(o.props.scale);
    out.push({
      x,
      y: heightAt(hf, x, z),
      z,
      turn: tileHash(Math.round(x * 8), Math.round(z * 8), 104) * Math.PI * 2,
      height: lerp(rules.height, 0.6) * k,
      size: k,
      phase: tileHash(Math.round(x * 8), Math.round(z * 8), 107) * Math.PI * 2,
      rank: 0,
      manual: true,
    });
  }
  return out.filter((p) => inRegion(region, p.x, p.z));
}

export function scatterLilies(
  area: DecorArea,
  blocked: (x: number, z: number) => boolean,
  rules: LilyRules = LILIES,
  field: FlowField = flowField(area),
  region?: Region,
): Lily[] {
  if (area.settings.interior === true) return [];
  const clear = clearings(area, GRASS.clear);
  const still = (x: number, z: number) => {
    const i = flowIndex(field, Math.floor(x), Math.floor(z));
    return i < 0 || Math.hypot(field.x[i] ?? 0, field.z[i] ?? 0) < rules.calm;
  };
  const hot = springAround(area, 1);
  const out: Lily[] = [];
  const [i0, i1] = cells(Math.floor(area.width / rules.step), rules.step, region?.x0, region?.x1);
  const [j0, j1] = cells(Math.floor(area.height / rules.step), rules.step, region?.z0, region?.z1);
  for (let j = j0; j < j1; j++)
    for (let i = i0; i < i1; i++) {
      if (tileHash(i, j, 111) >= rules.density) continue;
      const x = (i + 0.2 + tileHash(i, j, 112) * 0.6) * rules.step;
      const z = (j + 0.2 + tileHash(i, j, 113) * 0.6) * rules.step;
      if (!wetAt(area, x, z) || seaAt(area, x, z) > 0 || !still(x, z) || hot(x, z) || !patchOn(x, z, rules.patch)) continue;
      if (RING8.some(([cx, cz]) => !wetAt(area, x + cx * rules.margin, z + cz * rules.margin))) continue;
      if ((waterDepth(area, x, z) ?? 0) < rules.depth || clear.some((r) => inRect(r, x, z)) || blocked(x, z)) continue;
      out.push({
        x,
        y: waterSurface(area, x, z) + rules.lift,
        z,
        turn: tileHash(i, j, 114) * Math.PI * 2,
        size: lerp(rules.size, tileHash(i, j, 115)),
        bloom: tileHash(i, j, 116) < rules.bloom,
        manual: false,
      });
    }
  for (const { o, x, z } of manual(area, 'lily'))
    out.push({
      x,
      y: waterSurface(area, x, z) + rules.lift,
      z,
      turn: tileHash(Math.round(x * 8), Math.round(z * 8), 114) * Math.PI * 2,
      size: lerp(rules.size, 0.6) * scaleOf(o.props.scale),
      bloom: o.props.bloom === true,
      manual: true,
    });
  return out.filter((p) => inRegion(region, p.x, p.z));
}
