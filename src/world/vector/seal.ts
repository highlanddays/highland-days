import type { GroundLayer } from '../../config/ground';
import { DOOR_STEP, HOUSE, SEAL } from '../../config/world';
import { buildingDeck, buildingDoorX } from '../props/variety';

type Point = [number, number];

export interface Lot {
  x: number;
  y: number;
  w: number;
  h: number;
  door?: Point;
}

export interface SealPatch {
  kind: 'patch';
  material: GroundLayer;
  soft: number;
  points: Point[];
}

interface Placed {
  kind: string;
  x: number;
  y: number;
  props: Record<string, unknown>;
}

export type Side = 'n' | 's' | 'e' | 'w';
const SIDES: readonly Side[] = ['n', 's', 'e', 'w'];
const NORMAL: Record<Side, Point> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const CORNERS: readonly [Side, Side][] = [
  ['n', 'e'],
  ['n', 'w'],
  ['s', 'e'],
  ['s', 'w'],
];
const FILL: Readonly<Partial<Record<GroundLayer, GroundLayer>>> = SEAL.fill;
const MODELS: readonly string[] = SEAL.models;

const inside = (r: Lot, x: number, z: number) => x >= r.x && x <= r.x + r.w && z >= r.y && z <= r.y + r.h;

export function lotsOf(objects: readonly Placed[], collisions: readonly Lot[]): Lot[] {
  const out: Lot[] = [];
  for (const o of objects) {
    const model = String(o.props.model);
    if (o.kind !== 'prop' || !MODELS.includes(model) || Number(o.props.rotation ?? 0) % 360 !== 0) continue;
    if (model === 'building') {
      const w = Number(o.props.w);
      const d = Number(o.props.d);
      const gated = typeof o.props.gate === 'string' && o.props.gate !== '';
      const wall = gated ? 0.15 : 0;
      const front = gated ? HOUSE.yard.d + wall : o.props.porch === true ? DOOR_STEP.porch.d : 0;
      const wallZ = o.y + d / 2;
      const step = DOOR_STEP.building;
      const deck = buildingDeck(o.props);
      const doorZ = front > 0 ? wallZ + front : deck ? wallZ + deck.d : wallZ + step.gap + step.d;
      out.push({ x: o.x - w / 2 - wall, y: o.y - d / 2, w: w + wall * 2, h: d + front, door: [o.x + buildingDoorX(o.props), doorZ] });
      continue;
    }
    const hit = collisions.filter((r) => inside(r, o.x, o.y)).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    if (hit) out.push(hit);
  }
  return out;
}

function probes(lot: Lot, side: Side): Point[] {
  const { inset } = SEAL;
  const horizontal = side === 'n' || side === 's';
  const span = horizontal ? lot.w : lot.h;
  const from = horizontal ? lot.x : lot.y;
  const edge = side === 'n' ? lot.y : side === 's' ? lot.y + lot.h : side === 'w' ? lot.x : lot.x + lot.w;
  const along = span > inset * 2 ? [from + inset, from + span / 2, from + span - inset] : [from + span / 2];
  return along.map((a): Point => (horizontal ? [a, edge] : [edge, a]));
}

function firstHard(
  start: Point,
  side: Side,
  lots: readonly Lot[],
  self: Lot,
  materialAt: (x: number, z: number) => GroundLayer,
): { d: number; material: GroundLayer } | null {
  const [nx, nz] = NORMAL[side];
  for (let s = SEAL.step; s <= SEAL.reach + 1e-6; s += SEAL.step) {
    const x = start[0] + nx * s;
    const z = start[1] + nz * s;
    if (lots.some((r) => r !== self && inside(r, x, z))) return { d: s, material: SEAL.between };
    const ground = materialAt(x, z);
    if (ground === 'water') return null;
    const fill = FILL[ground];
    if (fill) return { d: s, material: fill };
  }
  return null;
}

function strip(lot: Lot, side: Side, depth: number): Point[] {
  const { tuck } = SEAL;
  const [x0, x1, z0, z1] =
    side === 'n'
      ? [lot.x, lot.x + lot.w, lot.y - depth, lot.y + tuck]
      : side === 's'
        ? [lot.x, lot.x + lot.w, lot.y + lot.h - tuck, lot.y + lot.h + depth]
        : side === 'w'
          ? [lot.x - depth, lot.x + tuck, lot.y, lot.y + lot.h]
          : [lot.x + lot.w - tuck, lot.x + lot.w + depth, lot.y, lot.y + lot.h];
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

export interface SideGap {
  gap: number;
  material: GroundLayer;
}

export function sideGaps(
  lot: Lot,
  lots: readonly Lot[],
  materialAt: (x: number, z: number) => GroundLayer,
  min: number = SEAL.min,
): Map<Side, SideGap> {
  const out = new Map<Side, SideGap>();
  for (const side of SIDES) {
    const hits = probes(lot, side)
      .map((p) => firstHard(p, side, lots, lot, materialAt))
      .filter((h) => h !== null);
    const gaps = hits.filter((h) => h.d > min);
    if (gaps.length === 0 || hits.length < Math.min(SEAL.votes, probes(lot, side).length)) continue;
    const counts = new Map<GroundLayer, number>();
    for (const h of gaps) counts.set(h.material, (counts.get(h.material) ?? 0) + 1);
    const material = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? SEAL.between;
    out.set(side, { gap: Math.max(...gaps.map((h) => h.d)), material });
  }
  return out;
}

export function sealGaps(lots: readonly Lot[], materialAt: (x: number, z: number) => GroundLayer): SealPatch[] {
  const out: SealPatch[] = [];
  for (const lot of lots) {
    const sealedSides = new Map<Side, { depth: number; material: GroundLayer }>();
    for (const [side, { gap, material }] of sideGaps(lot, lots, materialAt)) {
      const depth = gap + SEAL.overlap;
      sealedSides.set(side, { depth, material });
      out.push({ kind: 'patch', material, soft: SEAL.soft, points: strip(lot, side, depth) });
    }
    for (const [ns, ew] of CORNERS) {
      const a = sealedSides.get(ns);
      const b = sealedSides.get(ew);
      if (!a || !b) continue;
      const x0 = ew === 'w' ? lot.x - b.depth : lot.x + lot.w;
      const z0 = ns === 'n' ? lot.y - a.depth : lot.y + lot.h;
      const x1 = x0 + b.depth;
      const z1 = z0 + a.depth;
      out.push({
        kind: 'patch',
        material: a.material,
        soft: SEAL.soft,
        points: [
          [x0, z0],
          [x1, z0],
          [x1, z1],
          [x0, z1],
        ],
      });
    }
  }
  for (const lot of lots) {
    if (!lot.door) continue;
    const [dx, dz] = lot.door;
    const half = DOOR_STEP.building.w / 2;
    for (let s: number = SEAL.step; s <= SEAL.walk + 1e-6; s += SEAL.step) {
      if (lots.some((r) => r !== lot && (inside(r, dx - half, dz + s) || inside(r, dx + half, dz + s)))) break;
      const ground = materialAt(dx, dz + s);
      if (ground === 'water') break;
      const fill = FILL[ground];
      if (!fill) continue;
      if (s > SEAL.min)
        out.push({
          kind: 'patch',
          material: fill,
          soft: SEAL.soft,
          points: [
            [dx - half, dz - SEAL.tuck],
            [dx + half, dz - SEAL.tuck],
            [dx + half, dz + s + SEAL.overlap],
            [dx - half, dz + s + SEAL.overlap],
          ],
        });
      break;
    }
  }
  return out;
}
