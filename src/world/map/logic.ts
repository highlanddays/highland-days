import {
  BRIDGE,
  DOOR_STEP,
  HEIGHT_STEP,
  HILL,
  type OBJECT_RULES,
  TERRAIN_SHAPE,
  WATER,
  WATER_DEPTH,
  WORLD_VECTOR,
  STAIRS,
} from '../../config/world';
import { bakeHeights, heightAt, type Heightfield, type Relief } from './height';
import { cellOf, type Cells } from './pages';
import { buildingDeck, buildingDoorX } from '../props/variety';
import { kindAt, terrainSize, wetTile, type TerrainTiles, type TileFlags, type TileNumbers } from './tiles';

export type ObjectKind = keyof typeof OBJECT_RULES;
export type Props = Record<string, string | number | boolean>;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapObject extends Rect {
  id: number;
  kind: ObjectKind;
  name: string;
  props: Props;
}

export interface AreaData {
  id: string;
  width: number;
  height: number;
  terrain: TerrainTiles;
  heights: TileNumbers;
  farmable: TileFlags;
  collisions: Rect[];
  objects: MapObject[];
  spawns: Record<string, { x: number; y: number }>;
  settings: Props;
  field?: Heightfield;
  splat?: Cells<Uint8Array>;
  ledges?: Cells<Uint8Array>;
  flow?: Int8Array;
  sea?: Uint8Array;
}

export const tileIndex = (area: Pick<AreaData, 'width'>, x: number, y: number): number => y * area.width + x;

type Surface = Pick<AreaData, 'width' | 'height' | 'heights' | 'terrain' | 'objects'>;

export function tileLevel(area: Pick<AreaData, 'width' | 'height' | 'heights' | 'terrain'>, tx: number, ty: number): number {
  const i = tileIndex(area, Math.min(area.width - 1, Math.max(0, tx)), Math.min(area.height - 1, Math.max(0, ty)));
  return (area.heights[i] ?? 0) * HEIGHT_STEP - (wetTile(area.terrain, i) ? WATER_DEPTH : 0);
}

export function hillShape(d: number, flat: number): number {
  if (d >= 1) return 0;
  const t = d <= flat ? 1 : (1 - d) / (1 - flat);
  return t * t * (3 - 2 * t);
}

const hillCache = new WeakMap<object, Float32Array>();

export function hillGrid(area: Surface): Float32Array {
  const cached = hillCache.get(area);
  if (cached) return cached;
  const W = area.width + 1;
  const grid = new Float32Array(W * (area.height + 1));
  for (const o of area.objects) {
    if (o.kind !== 'hill' || o.w <= 0 || o.h <= 0) continue;
    const height = Number(o.props.height);
    const flat = Number(o.props.flat ?? HILL.flat);
    const [cx, cy, rx, ry] = [o.x + o.w / 2, o.y + o.h / 2, o.w / 2, o.h / 2];
    for (let y = Math.max(0, Math.floor(o.y)); y <= Math.min(area.height, Math.ceil(o.y + o.h)); y++)
      for (let x = Math.max(0, Math.floor(o.x)); x <= Math.min(area.width, Math.ceil(o.x + o.w)); x++) {
        const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
        grid[y * W + x] = (grid[y * W + x] ?? 0) + height * hillShape(d, flat);
      }
  }
  hillCache.set(area, grid);
  return grid;
}

export const cornerHill = (area: Surface, cx: number, cy: number): number => hillGrid(area)[cy * (area.width + 1) + cx] ?? 0;

export function hillAt(area: Surface, x: number, y: number): number {
  const tx = Math.min(area.width - 1, Math.max(0, Math.floor(x)));
  const ty = Math.min(area.height - 1, Math.max(0, Math.floor(y)));
  const u = Math.min(1, Math.max(0, x - tx));
  const v = Math.min(1, Math.max(0, y - ty));
  const a = cornerHill(area, tx, ty);
  const b = cornerHill(area, tx, ty + 1);
  const c = cornerHill(area, tx + 1, ty + 1);
  const d = cornerHill(area, tx + 1, ty);
  return v >= u ? a + (c - b) * u + (b - a) * v : a + (d - a) * u + (c - d) * v;
}

type Ground = Surface & Partial<Pick<AreaData, 'id' | 'collisions' | 'settings' | 'field'>>;

const levelElevation = (area: Surface, x: number, y: number): number => tileLevel(area, Math.floor(x), Math.floor(y)) + hillAt(area, x, y);

function hillHeight(area: Surface, x: number, y: number): number {
  let sum = 0;
  for (const o of area.objects) {
    if (o.kind !== 'hill' || o.w <= 0 || o.h <= 0) continue;
    const d = Math.hypot((x - o.x - o.w / 2) / (o.w / 2), (y - o.y - o.h / 2) / (o.h / 2));
    sum += Number(o.props.height) * hillShape(d, Number(o.props.flat ?? HILL.flat));
  }
  return sum;
}

const FLAT_TERRAIN = new Set<string>(TERRAIN_SHAPE.flatTerrain);
const FLAT_KINDS = new Set<string>(TERRAIN_SHAPE.flatKinds);

export function flatTiles(area: Ground, collisions = true): Uint8Array {
  const flat = new Uint8Array(area.width * area.height);
  for (let i = 0; i < flat.length; i++) if (FLAT_TERRAIN.has(kindAt(area.terrain, i) ?? '')) flat[i] = 1;
  const m = TERRAIN_SHAPE.flatMargin;
  const mark = (r: Rect) => {
    for (let ty = Math.max(0, Math.floor(r.y - m)); ty < Math.min(area.height, Math.ceil(r.y + r.h + m)); ty++)
      for (let tx = Math.max(0, Math.floor(r.x - m)); tx < Math.min(area.width, Math.ceil(r.x + r.w + m)); tx++)
        flat[ty * area.width + tx] = 1;
  };
  if (collisions) for (const r of area.collisions ?? []) mark(r);
  for (const o of area.objects) {
    if (FLAT_KINDS.has(o.kind) || (o.kind === 'prop' && o.props.model === 'stairs')) mark(o);
    const half = o.kind === 'prop' ? TERRAIN_SHAPE.flatProps[String(o.props.model)] : undefined;
    if (half !== undefined) mark({ x: o.x + o.w / 2 - half, y: o.y + o.h / 2 - half, w: half * 2, h: half * 2 });
  }
  return flat;
}

export function reliefOf(area: Ground): Relief | null {
  if (!area.settings || area.settings.interior === true) return null;
  const k = Number(area.settings.relief ?? 1);
  if (!(k > 0)) return null;
  const { large, small, falloff } = TERRAIN_SHAPE.relief;
  return { large: { amp: large.amp * k, size: large.size }, small: { amp: small.amp * k, size: small.size }, falloff };
}

export function seedOf(id: string): number {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) | 0;
  return h;
}

const fieldCache = new WeakMap<object, Heightfield>();

export function heightfieldOf(area: Ground): Heightfield {
  if (area.field) return area.field;
  const cached = fieldCache.get(area);
  if (cached) return cached;
  const ramps = 'collisions' in area && 'settings' in area && 'id' in area ? rampsOf(area as AreaData) : [];
  const field = bakeHeights({
    width: area.width,
    height: area.height,
    cell: TERRAIN_SHAPE.cell,
    level: (tx, ty) => tileLevel(area, tx, ty),
    lift: (x, z) => hillHeight(area, x, z),
    override: (x, z) => {
      const ramp = ramps.find((r) => x >= r.x && x <= r.x + r.w && z >= r.y && z <= r.y + r.h);
      return ramp ? ramp.base + rampProgress(ramp, x, z) * ramp.rise : null;
    },
    flat: flatTiles(area),
    relief: reliefOf(area),
    seed: seedOf(area.id ?? 'area'),
  });
  fieldCache.set(area, field);
  return field;
}

export function elevation(area: Ground, x: number, y: number): number {
  return heightAt(heightfieldOf(area), x, y);
}

export function isBlocked(area: AreaData, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= area.width || y >= area.height) return true;
  if (wetTile(area.terrain, tileIndex(area, Math.floor(x), Math.floor(y)))) return true;
  return railBlocked(area, x, y, 0) || area.collisions.some((r) => inside(r, x, y));
}

export function doorTargets(area: AreaData): string[] {
  return [...new Set(area.objects.filter((o) => o.kind === 'door').map((o) => String(o.props.targetArea)))];
}

export const RAMP_DIRS = ['n', 's', 'e', 'w'] as const;
export type RampDir = (typeof RAMP_DIRS)[number];
export interface Ramp extends Rect {
  dir: RampDir;
  base: number;
  rise: number;
}

const rampCache = new WeakMap<AreaData, Ramp[]>();
const UP: Record<RampDir, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

export function rampsOf(area: AreaData): Ramp[] {
  const cached = rampCache.get(area);
  if (cached) return cached;
  const ramps = area.objects
    .filter((o) => o.kind === 'prop' && o.props.model === 'stairs')
    .map((o) => {
      const w = Number(o.props.w ?? 1);
      const h = Number(o.props.d ?? 1);
      const dir = RAMP_DIRS.find((d) => d === o.props.dir) ?? 'n';
      const [ux, uy] = UP[dir];
      const cx = o.x + o.w / 2;
      const cy = o.y + o.h / 2;
      const base = levelElevation(area, cx - (ux * w) / 2 + ux * 0.01, cy - (uy * h) / 2 + uy * 0.01);
      return { x: cx - w / 2, y: cy - h / 2, w, h, dir, base, rise: Number(o.props.rise ?? 1) * HEIGHT_STEP };
    });
  rampCache.set(area, ramps);
  return ramps;
}

export const stairCount = (rise: number): number => Math.max(2, Math.round(rise * STAIRS.perMeter));

export const rampAt = (area: AreaData, x: number, y: number): Ramp | null =>
  rampsOf(area).find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) ?? null;

export interface Step extends Rect {
  top: number;
}

const stepCache = new WeakMap<AreaData, Step[]>();

export function stepsOf(area: AreaData): Step[] {
  const cached = stepCache.get(area);
  if (cached) return cached;
  const steps: Step[] = [];
  for (const o of area.objects) {
    if (o.kind !== 'prop' || Number(o.props.rotation ?? 0) !== 0) continue;
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h / 2;
    const base = elevation(area, cx, cy);
    if (o.props.model === 'building') {
      const { building, porch } = DOOR_STEP;
      const w = Number(o.props.w ?? 6);
      const front = cy + Number(o.props.d ?? building.depth) / 2;
      const doorX = cx + buildingDoorX(o.props);
      const deck = buildingDeck(o.props);
      if (deck) steps.push({ x: doorX - deck.w / 2, y: front, w: deck.w, h: deck.d, top: base + porch.h });
      else steps.push({ x: doorX - building.w / 2, y: front + building.gap, w: building.w, h: building.d, top: base + building.h });
      if (o.props.porch === true) steps.push({ x: cx - w / 2, y: front, w, h: porch.d, top: base + porch.h });
    }
    if (o.props.model === 'farmhouse') {
      const { farmhouse } = DOOR_STEP;
      const front = cy + farmhouse.depth / 2 + farmhouse.gap;
      steps.push({ x: cx - farmhouse.w / 2, y: front, w: farmhouse.w, h: farmhouse.d, top: base + farmhouse.h });
    }
  }
  stepCache.set(area, steps);
  return steps;
}

export const onStructure = (area: AreaData, x: number, y: number): boolean =>
  rampAt(area, x, y) !== null || stepsOf(area).some((s) => inside(s, x, y));

export function rampProgress(r: Ramp, x: number, y: number): number {
  const t = { n: (r.y + r.h - y) / r.h, s: (y - r.y) / r.h, e: (x - r.x) / r.w, w: (r.x + r.w - x) / r.w }[r.dir];
  return Math.min(1, Math.max(0, t));
}

const inside = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

export interface Bridge extends Rect {
  cx: number;
  cy: number;
  length: number;
  width: number;
  angle: number;
  ux: number;
  uy: number;
  rails: boolean;
  deck: number;
  arch: number;
  style: string;
}

export const bridgeLocal = (b: Bridge, x: number, y: number): { u: number; v: number } => {
  const dx = x - b.cx;
  const dy = y - b.cy;
  return { u: dx * b.ux + dy * b.uy, v: dy * b.ux - dx * b.uy };
};

export function bridgeBox(cx: number, cy: number, length: number, width: number, angle: number): Rect {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const hx = (Math.abs(ux) * length + Math.abs(uy) * width) / 2;
  const hy = (Math.abs(uy) * length + Math.abs(ux) * width) / 2;
  return { x: cx - hx, y: cy - hy, w: hx * 2, h: hy * 2 };
}

const onDeck = (b: Bridge, x: number, y: number) => {
  const { u, v } = bridgeLocal(b, x, y);
  return Math.abs(u) <= b.length / 2 && Math.abs(v) <= b.width / 2;
};

export function archOf(style: string, length: number, wanted?: number): number {
  const fallback = (BRIDGE.arch as Readonly<Record<string, number>>)[style] ?? BRIDGE.arch.wood;
  return Math.max(0, Math.min(wanted ?? fallback, (BRIDGE.maxSlope * length) / Math.PI));
}

export function deckAt(b: Bridge, x: number, y: number): number {
  const t = (bridgeLocal(b, x, y).u + b.length / 2) / b.length;
  return b.deck + b.arch * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
}

const bridgeCache = new WeakMap<AreaData, Bridge[]>();

export function bridgesOf(area: AreaData): Bridge[] {
  const cached = bridgeCache.get(area);
  if (cached) return cached;
  const bridges = area.objects
    .filter((o) => o.kind === 'bridge')
    .map((o): Bridge => {
      const num = (k: string) => (typeof o.props[k] === 'number' ? o.props[k] : undefined);
      const angle = num('angle') ?? (o.w >= o.h ? 0 : Math.PI / 2);
      const length = num('length') ?? Math.max(o.w, o.h);
      const width = num('width') ?? Math.min(o.w, o.h);
      const cx = o.x + o.w / 2;
      const cy = o.y + o.h / 2;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      const reach = length / 2 + 0.5;
      const style = String(o.props.style ?? 'wood');
      const deck =
        Math.max(elevation(area, cx - ux * reach, cy - uy * reach), elevation(area, cx + ux * reach, cy + uy * reach)) +
        (style === 'pier' ? BRIDGE.pier.deck : BRIDGE.deck);
      const arch = archOf(style, length, num('arch'));
      return { x: o.x, y: o.y, w: o.w, h: o.h, cx, cy, length, width, angle, ux, uy, rails: o.props.rails === true, deck, arch, style };
    });
  bridgeCache.set(area, bridges);
  return bridges;
}

export const bridgeAt = (area: AreaData, x: number, y: number): Bridge | null =>
  bridgesOf(area).find((b) => inside(b, x, y) && onDeck(b, x, y)) ?? null;

export function bridgeGuide(area: AreaData, x: number, y: number, move: { x: number; y: number }): { x: number; y: number } {
  const size = Math.hypot(move.x, move.y);
  if (size === 0) return move;
  const { reach, cone } = BRIDGE.guide;
  for (const b of bridgesOf(area)) {
    const { u, v } = bridgeLocal(b, x, y);
    if (Math.abs(u) > b.length / 2 + reach || Math.abs(v) > b.width / 2) continue;
    const along = (move.x * b.ux + move.y * b.uy) / size;
    if (Math.abs(along) < Math.cos(cone)) return move;
    const s = Math.sign(along) * size;
    return { x: b.ux * s, y: b.uy * s };
  }
  return move;
}

export function bodyLevel(area: AreaData, x: number, y: number): number {
  const ramp = bridgeAt(area, x, y) ? null : rampAt(area, x, y);
  const stand = standHeight(area, x, y);
  if (!ramp) return stand;
  const count = stairCount(ramp.rise);
  const t = rampProgress(ramp, x, y) * count;
  return stand + ((STAIRS.body * ramp.rise) / count) * Math.min(1, t / 2, (count - t) / 2);
}

export function footHeight(area: AreaData, x: number, y: number): number {
  const ramp = bridgeAt(area, x, y) ? null : rampAt(area, x, y);
  const stand = standHeight(area, x, y);
  if (!ramp) return stand;
  const count = stairCount(ramp.rise);
  const length = ramp.dir === 'n' || ramp.dir === 's' ? ramp.h : ramp.w;
  const step = Math.min(count, Math.floor((rampProgress(ramp, x, y) + STAIRS.nosing / length) * count) + 1);
  return Math.max(stand, ramp.base + (step * ramp.rise) / count);
}

export function railBlocked(area: AreaData, x: number, y: number, r: number): boolean {
  const t = WORLD_VECTOR.rail;
  return bridgesOf(area).some((b) => {
    if (!b.rails) return false;
    const { u, v } = bridgeLocal(b, x, y);
    const side = Math.abs(v);
    const end = b.style === 'pier' && side < b.width / 2 && u + r > b.length / 2 - t && u - r < b.length / 2;
    return end || (Math.abs(u) - r < b.length / 2 && side + r > b.width / 2 - t && side - r < b.width / 2);
  });
}

export function standHeight(area: AreaData, x: number, y: number): number {
  const bridge = bridgeAt(area, x, y);
  if (bridge) return deckAt(bridge, x, y);
  const ground = elevation(area, x, y);
  return stepsOf(area).reduce((top, s) => (inside(s, x, y) ? Math.max(top, s.top) : top), ground);
}

export interface Body {
  radius: number;
  maxStep: number;
  shallowTiles: number;
  ledge: number;
  ledgeProbe: number;
}

export type WaterDepth = 'none' | 'shallow' | 'deep';
const shoreCache = new WeakMap<AreaData, number[]>();

export function shoreDistance(area: AreaData): number[] {
  const cached = shoreCache.get(area);
  if (cached) return cached;
  const dist = Array.from({ length: terrainSize(area.terrain) }, (_, i) => (wetTile(area.terrain, i) ? Infinity : 0));
  const queue: number[] = [];
  dist.forEach((d, i) => {
    if (d === 0) queue.push(i);
  });
  for (const i of queue) {
    const x = i % area.width;
    const y = Math.floor(i / area.width);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= area.width || ny >= area.height) continue;
        const j = tileIndex(area, nx, ny);
        if ((dist[j] ?? 0) > (dist[i] ?? 0) + 1) {
          dist[j] = (dist[i] ?? 0) + 1;
          queue.push(j);
        }
      }
  }
  shoreCache.set(area, dist);
  return dist;
}

const deepCache = new WeakMap<AreaData, Map<number, Uint8Array>>();

const deepTile = (area: AreaData, x: number, y: number): boolean => {
  const i = tileIndex(area, x, y);
  if (!wetTile(area.terrain, i)) return false;
  return (area.heights[i] ?? 0) * HEIGHT_STEP + WATER.surface - elevation(area, x + 0.5, y + 0.5) >= WATER.deep;
};

function deepBlock(area: AreaData, bx: number, by: number): Uint8Array {
  let blocks = deepCache.get(area);
  if (!blocks) deepCache.set(area, (blocks = new Map<number, Uint8Array>()));
  const size = WORLD_VECTOR.chunk;
  const key = by * Math.ceil(area.width / size) + bx;
  const hit = blocks.get(key);
  if (hit) return hit;
  const out = new Uint8Array(size * size);
  for (let y = by * size; y < Math.min(area.height, (by + 1) * size); y++)
    for (let x = bx * size; x < Math.min(area.width, (bx + 1) * size); x++)
      if (deepTile(area, x, y)) out[(y - by * size) * size + x - bx * size] = 1;
  blocks.set(key, out);
  return out;
}

export function deepAt(area: AreaData, i: number): boolean {
  const size = WORLD_VECTOR.chunk;
  const x = i % area.width;
  const y = (i - x) / area.width;
  const bx = Math.floor(x / size);
  const by = Math.floor(y / size);
  return deepBlock(area, bx, by)[(y - by * size) * size + x - bx * size] === 1;
}

export function deepWater(area: AreaData): Uint8Array {
  const out = new Uint8Array(area.width * area.height);
  for (let i = 0; i < out.length; i++) if (deepAt(area, i)) out[i] = 1;
  return out;
}

export function isDeep(area: AreaData, i: number, shallowTiles: number): boolean {
  if (!wetTile(area.terrain, i)) return false;
  return area.field ? deepAt(area, i) : (shoreDistance(area)[i] ?? 0) > shallowTiles;
}

export function waterAt(area: AreaData, x: number, y: number, shallowTiles: number): WaterDepth {
  if (x < 0 || y < 0 || x >= area.width || y >= area.height) return 'none';
  const i = tileIndex(area, Math.floor(x), Math.floor(y));
  if (!wetTile(area.terrain, i)) return 'none';
  return isDeep(area, i, shallowTiles) ? 'deep' : 'shallow';
}

export function walkLevel(area: AreaData, x: number, y: number): number {
  const bridge = bridgeAt(area, x, y);
  if (bridge) return deckAt(bridge, x, y);
  const inMap = x >= 0 && y >= 0 && x < area.width && y < area.height;
  if (inMap && wetTile(area.terrain, tileIndex(area, Math.floor(x), Math.floor(y)))) {
    if (!area.field) return tileLevel(area, Math.floor(x), Math.floor(y)) + WATER_DEPTH;
    const i = tileIndex(area, Math.floor(x), Math.floor(y));
    return Math.max(elevation(area, x, y), (area.heights[i] ?? 0) * HEIGHT_STEP + WATER.surface - WATER.deep);
  }
  return standHeight(area, x, y);
}

const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;
export const LEDGE_SCALE = 20;
const RING = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)] as const);

export function ledgeSpan(area: AreaData, x: number, y: number, probe: number): number {
  let lo = walkLevel(area, x, y);
  let hi = lo;
  for (const [cx, cy] of RING) {
    const h = walkLevel(area, x + cx * probe, y + cy * probe);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return hi - lo;
}

export function ledgeAt(area: AreaData, x: number, y: number): number {
  const f = area.field;
  if (!area.ledges || !f) return 0;
  const i = Math.floor(x / f.cell);
  const j = Math.floor(y / f.cell);
  if (i < 0 || j < 0 || i >= f.cols || j >= f.rows) return 0;
  return cellOf(area.ledges, f.cols, 1, i, j) / LEDGE_SCALE;
}

export function seaAt(area: Pick<AreaData, 'width' | 'height' | 'sea'>, x: number, y: number): number {
  if (!area.sea || x < 0 || y < 0 || x >= area.width || y >= area.height) return 0;
  return area.sea[tileIndex(area, Math.floor(x), Math.floor(y))] ?? 0;
}

export const beyondSea = (area: Pick<AreaData, 'width' | 'height' | 'sea'>, x: number, y: number): boolean =>
  seaAt(area, x, y) > WORLD_VECTOR.coast.limit;

export function bodyBlocked(area: AreaData, x: number, y: number, from: number, body: Body, lift = 0): boolean {
  const r = body.radius;
  if (x - r < 0 || y - r < 0 || x + r > area.width || y + r > area.height) return true;
  if (beyondSea(area, x, y)) return true;
  const here = walkLevel(area, x, y);
  let worst = Math.abs(here - from);
  for (const [dx, dy] of CORNERS) worst = Math.max(worst, Math.abs(walkLevel(area, x + dx * r, y + dy * r) - here));
  if (worst > body.maxStep + lift) return true;
  if (worst > body.maxStep && ledgeSpan(area, x, y, body.ledgeProbe) > body.ledge) return true;
  if (area.ledges) {
    let ledge = ledgeAt(area, x, y);
    for (const [dx, dy] of CORNERS) ledge = Math.max(ledge, ledgeAt(area, x + dx * r, y + dy * r));
    if (ledge > 0 && (lift <= 0 || ledge > body.ledge)) return true;
  }
  if (railBlocked(area, x, y, r)) return true;
  return area.collisions.some((c) => x + r > c.x && x - r < c.x + c.w && y + r > c.y && y - r < c.y + c.h);
}

export function forgetGround(area: AreaData): void {
  shoreCache.delete(area);
  deepCache.delete(area);
  rampCache.delete(area);
  stepCache.delete(area);
}
