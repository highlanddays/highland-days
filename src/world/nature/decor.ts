import { GROUND_LAYERS } from '../../config/ground';
import { FLOWERS, GRASS, ROCKS } from '../../config/world';
import { heightAt, valueNoise, type Heightfield } from '../map/height';
import { heightfieldOf, type AreaData } from '../map/logic';
import { tileHash } from '../map/terrain';
import { clamp01, clearings, inRect, layerWeight, nearField, slopeAt, smoothstep, type GrassArea } from './grass';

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

type DecorArea = GrassArea & Pick<AreaData, 'settings'>;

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

const FLOWERY = new Set<number>([GROUND_LAYERS.indexOf('grass_flowers')]);
const FLOWERY_TERRAIN = new Set(['grass_flowers']);
const GRASSY_ROCK = new Set<number>([GROUND_LAYERS.indexOf('grass'), GROUND_LAYERS.indexOf('grass_flowers')]);
const GRASSY_ROCK_TERRAIN = new Set(['grass', 'grass_flowers']);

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

export function scatterFlowers(area: DecorArea, blocked: (x: number, z: number) => boolean, rules: FlowerRules = FLOWERS): Flower[] {
  if (area.settings.interior === true) return [];
  const hf = heightfieldOf(area);
  const clear = clearings(area, GRASS.clear);
  const out: Flower[] = [];
  const cols = Math.floor(area.width / rules.step);
  const rows = Math.floor(area.height / rules.step);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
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
  return out;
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
  area.terrain[Math.min(area.height - 1, Math.max(0, Math.floor(z))) * area.width + Math.min(area.width - 1, Math.max(0, Math.floor(x)))];

export function scatterRocks(area: DecorArea, blocked: (x: number, z: number) => boolean, rules: RockRules = ROCKS): Rock[] {
  if (area.settings.interior === true) return [];
  const hf = heightfieldOf(area);
  const clear = clearings(area, GRASS.clear);
  const out: Rock[] = [];
  const cols = Math.floor(area.width / rules.step);
  const rows = Math.floor(area.height / rules.step);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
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
  return out;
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
