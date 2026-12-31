import { WORLD_VECTOR } from '../../config/world';
import type { RiverShape } from './schema';
import { nearestSegment, segmentGrid, type SegmentGrid } from './segments';

export interface RiverPath {
  x: number[];
  z: number[];
  half: number[];
  depth: number[];
  level: number[];
  bank: number[];
  box: { x0: number; z0: number; x1: number; z1: number };
}

export interface RiverHit {
  inside: number;
  half: number;
  depth: number;
  dx: number;
  dz: number;
  dist: number;
  level: number;
  bank: number;
  behind: number;
}

const cache = new WeakMap<RiverShape, RiverPath>();

const catmull = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

function bankLine(path: RiverPath): number[] {
  const { fall } = WORLD_VECTOR.river;
  const { level } = path;
  const out = [...level];
  const cuts = level.flatMap((l, k) => (k > 0 && l !== level[k - 1] ? [k] : []));
  cuts.forEach((k0, n) => {
    const above = level[k0 - 1] ?? 0;
    const below = level[k0] ?? 0;
    const run = [0];
    const end = cuts[n + 1] ?? level.length - 1;
    for (let k = k0 + 1; k <= end; k++)
      run.push((run.at(-1) ?? 0) + Math.hypot((path.x[k] ?? 0) - (path.x[k - 1] ?? 0), (path.z[k] ?? 0) - (path.z[k - 1] ?? 0)));
    const pace = Math.max(fall, (above - below) / (run.at(-1) || 1));
    run.forEach((s, i) => {
      out[k0 + i] = Math.max(below, above - s * pace);
    });
  });
  return out;
}

export function riverPath(r: RiverShape): RiverPath {
  const cached = cache.get(r);
  if (cached) return cached;
  const { width, depth, sample } = WORLD_VECTOR.river;
  const pts = r.points.map((p) => ({ x: p[0], z: p[1], w: p[2] ?? r.width ?? width, d: p[3] ?? r.depth ?? depth, l: p[4] ?? NaN }));
  const n = pts.length;
  const at = (i: number) => {
    const first = pts[0] ?? { x: 0, z: 0, w: width, d: depth };
    const last = pts[n - 1] ?? first;
    if (i < 0) {
      const next = pts[1] ?? first;
      return { x: 2 * first.x - next.x, z: 2 * first.z - next.z };
    }
    if (i >= n) {
      const prev = pts[n - 2] ?? last;
      return { x: 2 * last.x - prev.x, z: 2 * last.z - prev.z };
    }
    return pts[i] ?? first;
  };
  const path: RiverPath = {
    x: [],
    z: [],
    half: [],
    depth: [],
    level: [],
    bank: [],
    box: { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity },
  };
  const push = (x: number, z: number, w: number, d: number, l: number) => {
    path.x.push(x);
    path.z.push(z);
    path.half.push(w / 2);
    path.depth.push(d);
    path.level.push(l);
    const reach = w / 2;
    path.box.x0 = Math.min(path.box.x0, x - reach);
    path.box.z0 = Math.min(path.box.z0, z - reach);
    path.box.x1 = Math.max(path.box.x1, x + reach);
    path.box.z1 = Math.max(path.box.z1, z + reach);
  };
  for (let i = 0; i < n - 1; i++) {
    const a = at(i - 1);
    const b = pts[i];
    const c = pts[i + 1];
    const d = at(i + 2);
    if (!b || !c) continue;
    const steps = Math.max(1, Math.ceil(Math.hypot(c.x - b.x, c.z - b.z) / sample));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      push(catmull(a.x, b.x, c.x, d.x, t), catmull(a.z, b.z, c.z, d.z, t), b.w + (c.w - b.w) * t, b.d + (c.d - b.d) * t, b.l);
    }
  }
  const last = pts[n - 1];
  if (last) push(last.x, last.z, last.w, last.d, last.l);
  path.bank = bankLine(path);
  cache.set(r, path);
  return path;
}

const grids = new WeakMap<RiverPath, SegmentGrid>();

const gridOf = (path: RiverPath): SegmentGrid => {
  let g = grids.get(path);
  if (!g) {
    g = segmentGrid(
      path.x.length - 1,
      (j) => [path.x[j] ?? 0, path.z[j] ?? 0, path.x[j + 1] ?? 0, path.z[j + 1] ?? 0],
      WORLD_VECTOR.river.indexCell,
    );
    grids.set(path, g);
  }
  return g;
};

export function riverHit(path: RiverPath, x: number, z: number, reach: number): RiverHit | null {
  const { box } = path;
  if (x < box.x0 - reach || x > box.x1 + reach || z < box.z0 - reach || z > box.z1 + reach) return null;
  const part = (j: number) => {
    const ax = path.x[j] ?? 0;
    const az = path.z[j] ?? 0;
    const dx = (path.x[j + 1] ?? 0) - ax;
    const dz = (path.z[j + 1] ?? 0) - az;
    const len = dx * dx + dz * dz;
    const t = len > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len)) : 0;
    return { t, dist: Math.hypot(x - (ax + dx * t), z - (az + dz * t)) };
  };
  const count = path.x.length - 1;
  let best = Infinity;
  let seg = 0;
  let along = 0;
  if (count > WORLD_VECTOR.river.indexFrom) {
    const near = nearestSegment(gridOf(path), x, z, (j) => part(j).dist);
    best = near.d;
    seg = near.j;
    along = part(seg).t;
  } else
    for (let j = 0; j < count; j++) {
      const { t, dist } = part(j);
      if (dist < best) {
        best = dist;
        seg = j;
        along = t;
      }
    }
  const lerp = (v: number[]) => (v[seg] ?? 0) + ((v[seg + 1] ?? v[seg] ?? 0) - (v[seg] ?? 0)) * along;
  const dx = (path.x[seg + 1] ?? 0) - (path.x[seg] ?? 0);
  const dz = (path.z[seg + 1] ?? 0) - (path.z[seg] ?? 0);
  const len = Math.hypot(dx, dz) || 1;
  const half = lerp(path.half);
  const cell = along < 1e-6 && seg > 0 ? seg - 1 : seg;
  const behind = seg === 0 ? Math.max(0, ((path.x[0] ?? 0) - x) * (dx / len) + ((path.z[0] ?? 0) - z) * (dz / len)) : 0;
  return {
    inside: half - best,
    half,
    depth: lerp(path.depth),
    dx: dx / len,
    dz: dz / len,
    dist: best,
    level: path.level[cell] ?? NaN,
    bank: cell === seg ? lerp(path.bank) : (path.bank[seg] ?? NaN),
    behind,
  };
}

const riverEnd = (r: RiverShape, last: boolean): { x: number; z: number; half: number } => {
  const path = riverPath(r);
  const k = last ? path.x.length - 1 : 0;
  return { x: path.x[k] ?? 0, z: path.z[k] ?? 0, half: path.half[k] ?? 0 };
};

export const riverMouth = (r: RiverShape) => riverEnd(r, true);
export const riverHead = (r: RiverShape) => riverEnd(r, false);
