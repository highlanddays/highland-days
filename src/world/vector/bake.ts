import { GROUND, GROUND_LAYERS, type GroundLayer } from '../../config/ground';
import { BRIDGE, DECOR_TYPES, HEIGHT_STEP, HILL, OBJECT_RULES, TERRAIN_SHAPE, WATER, WORLD_VECTOR } from '../../config/world';
import { bakeHeights, sampleAt, valueNoise, type Heightfield } from '../map/height';
import {
  LEDGE_SCALE,
  bridgeBox,
  flatTiles,
  hillShape,
  rampProgress,
  rampsOf,
  reliefOf,
  seedOf,
  type AreaData,
  type Rect,
} from '../map/logic';
import { edgeDistance, insidePolygon, lineDistance, signedDistance, smoothstep, type Point } from './geometry';
import { bytesOf, toBase64 } from './codec';
import { riverHit, riverHead, riverMouth, riverPath } from './river';
import { vectorAreaSchema, type BakedArea, type VectorArea, type VectorShape } from './schema';
import { lotsOf, sealGaps } from './seal';
import { flat } from '../map/pages';
import { wetTile } from '../map/tiles';

type Shape<K extends VectorShape['kind']> = Extract<VectorShape, { kind: K }>;

export const LAYER_COUNT = GROUND_LAYERS.length;
const layerOf = (name: string) => Math.max(0, GROUND_LAYERS.indexOf(name as (typeof GROUND_LAYERS)[number]));

const kinds = new WeakMap<VectorArea, Map<string, readonly VectorShape[]>>();

const only = <K extends VectorShape['kind']>(area: VectorArea, kind: K): readonly Shape<K>[] => {
  let byKind = kinds.get(area);
  if (!byKind) {
    byKind = new Map();
    kinds.set(area, byKind);
  }
  let list = byKind.get(kind);
  if (!list) {
    list = area.shapes.filter((s) => s.kind === kind);
    byKind.set(kind, list);
  }
  return list as readonly Shape<K>[];
};

const stacked = new WeakMap<VectorArea, readonly Shape<'plateau'>[]>();

const plateausOf = (area: VectorArea): readonly Shape<'plateau'>[] => {
  let list = stacked.get(area);
  if (!list) {
    const all = only(area, 'plateau');
    list = [...all.filter((p) => !p.carve).sort((a, b) => a.height - b.height), ...all.filter((p) => p.carve)];
    stacked.set(area, list);
  }
  return list;
};

interface Reach {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  ring?: readonly Point[];
  margin: number;
}

const leveled = (r: RiverShape): boolean => r.points[0]?.[4] !== undefined;
const valleyOf = (r: RiverShape): number => r.valley ?? WORLD_VECTOR.river.valley;

const SAFE = 0.01;
const reaches = new WeakMap<VectorShape, Reach | null>();

const around = (points: readonly (readonly number[])[], margin: number): Reach => {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x = 0, z = 0] of points) {
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
  }
  const m = margin + SAFE;
  return { x0: x0 - m, z0: z0 - m, x1: x1 + m, z1: z1 + m, margin: m };
};

function reachOf(s: VectorShape): Reach | null {
  if (reaches.has(s)) return reaches.get(s) ?? null;
  const { soft, pond: P, coast: C } = WORLD_VECTOR;
  const edge = (p: Shape<'plateau'>, kind: 'slope' | 'cliff') => (p.edge === kind ? p.width : undefined) ?? WORLD_VECTOR.edge[kind];
  let r: Reach | null;
  if (s.kind === 'patch') r = around(s.points, s.soft ?? soft);
  else if (s.kind === 'path') r = around(s.points, s.width / 2 + soft);
  else if (s.kind === 'flowers') r = s.points ? around(s.points, soft) : null;
  else if (s.kind === 'pond') r = around(s.points, Math.max(P.slope, (s.shoreWidth ?? P.shore) + soft));
  else if (s.kind === 'river') {
    const { box } = riverPath(s);
    const { shore, margin, lip } = WORLD_VECTOR.river;
    const reach = Math.max(P.slope, (s.shoreWidth ?? shore) + soft, leveled(s) ? margin + lip + valleyOf(s) : 0) + 0.5;
    r = around(
      [
        [box.x0, box.z0],
        [box.x1, box.z1],
      ],
      reach,
    );
  } else if (s.kind === 'hill')
    r = around(
      [
        [s.x - s.rx, s.z - s.rz],
        [s.x + s.rx, s.z + s.rz],
      ],
      0,
    );
  else if (s.kind === 'plateau')
    r = around(
      s.points,
      Math.max(edge(s, 'slope'), edge(s, 'cliff'), ...(s.edges ?? []).map((e) => e.width ?? 0)) + WORLD_VECTOR.ledge.band,
    );
  else if (s.kind === 'field')
    r = around(
      [
        [s.x, s.y],
        [s.x + s.w, s.y + s.h],
      ],
      0,
    );
  else {
    const beach = s.beach ?? C.beach;
    const margin = Math.max(s.shelf ?? C.shelf, beach + soft, beach, HILL.shore) + SAFE;
    r = { x0: -Infinity, z0: -Infinity, x1: Infinity, z1: Infinity, ring: s.points, margin };
  }
  reaches.set(s, r);
  return r;
}

const touches = (s: VectorShape, x0: number, z0: number, x1: number, z1: number): boolean => {
  const r = reachOf(s);
  if (!r) return true;
  if (r.x1 < x0 || r.x0 > x1 || r.z1 < z0 || r.z0 > z1) return false;
  if (!r.ring) return true;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const half = Math.hypot(x1 - x0, z1 - z0) / 2;
  return !(insidePolygon(r.ring, cx, cz) && edgeDistance(r.ring, cx, cz, true, half + r.margin + 1) > half + r.margin);
};

export const shapesIn = (area: VectorArea, z0: number, z1: number): VectorShape[] =>
  area.shapes.filter((s) => touches(s, 0, z0 - WORLD_VECTOR.bucket, area.width, z1 + WORLD_VECTOR.bucket));

export function localAreas(area: VectorArea, size: number = WORLD_VECTOR.bucket): (x: number, z: number) => VectorArea {
  const cache = new Map<string, VectorArea>();
  return (x, z) => {
    const bx = Math.floor(x / size);
    const bz = Math.floor(z / size);
    const key = `${String(bx)},${String(bz)}`;
    let local = cache.get(key);
    if (!local) {
      const shapes = area.shapes.filter((s) => touches(s, bx * size, bz * size, (bx + 1) * size, (bz + 1) * size));
      local = shapes.length === area.shapes.length ? area : { ...area, shapes };
      cache.set(key, local);
    }
    return local;
  };
}

export function cliffness(p: Shape<'plateau'>, x: number, z: number): number {
  let c = p.edge === 'cliff' ? 1 : 0;
  const blend = WORLD_VECTOR.edgeBlend;
  for (const e of p.edges ?? []) {
    const m = smoothstep(-blend, blend, signedDistance(e.points, x, z));
    c += ((e.edge === 'cliff' ? 1 : 0) - c) * m;
  }
  return c;
}

const rise = (edge: 'slope' | 'cliff', width: number, d: number): number =>
  edge === 'cliff' ? Math.max(0, 1 + d / width) : smoothstep(-width, 0, d);

function plateauCover(p: Shape<'plateau'>, x: number, z: number): number {
  const d = signedDistance(p.points, x, z);
  if (d >= 0) return 1;
  const width = (kind: 'slope' | 'cliff') => (p.edge === kind ? p.width : undefined) ?? WORLD_VECTOR.edge[kind];
  const blend = WORLD_VECTOR.edgeBlend;
  let t = rise(p.edge, width(p.edge), d);
  for (const e of p.edges ?? []) {
    const m = smoothstep(-blend, blend, signedDistance(e.points, x, z));
    if (m > 0) t += (rise(e.edge, e.width ?? width(e.edge), d) - t) * m;
  }
  return t;
}

interface Valley {
  outer: number;
  inner: number;
  level: number;
  bank: number;
}

function valleysAt(area: VectorArea, x: number, z: number): Valley[] {
  const { margin, lip } = WORLD_VECTOR.river;
  const out: Valley[] = [];
  for (const r of only(area, 'river')) {
    if (!leveled(r)) continue;
    const valley = valleyOf(r);
    const hit = riverHit(riverPath(r), x, z, margin + lip + valley);
    if (!hit) continue;
    const inner = 1 - smoothstep(margin, margin + lip, -hit.inside);
    const outer = (1 - smoothstep(margin + lip / 2, margin + lip + valley, -hit.inside)) * (1 - smoothstep(0, valley, hit.behind));
    if (outer > 0 || inner > 0) out.push({ outer: Math.max(outer, inner), inner, level: hit.level, bank: hit.bank });
  }
  return out;
}

export function plateauLevel(area: VectorArea, x: number, z: number): number {
  let h = 0;
  for (const p of plateausOf(area)) {
    const t = plateauCover(p, x, z);
    if (t > 0) h = h + (p.height * HEIGHT_STEP - h) * t;
  }
  const valleys = valleysAt(area, x, z);
  for (const v of valleys) h += (v.bank * HEIGHT_STEP - h) * v.outer;
  for (const v of valleys) h += (v.level * HEIGHT_STEP - h) * v.inner;
  return h;
}

const uncarved = (area: VectorArea, x: number, z: number): number =>
  valleysAt(area, x, z).reduce(
    (left, v) => left * (1 - v.outer),
    only(area, 'plateau').reduce((left, p) => (p.carve ? left * (1 - plateauCover(p, x, z)) : left), 1),
  );

export interface WaterHit {
  inside: number;
  slope: number;
  depth: number;
  dx: number;
  dz: number;
}

export interface WaterBody {
  river: boolean;
  shore: string;
  shoreWidth: number;
  level: number;
  hit(x: number, z: number): WaterHit | null;
}

const waterCache = new WeakMap<VectorArea, WaterBody[]>();

export function watersOf(area: VectorArea): WaterBody[] {
  const cached = waterCache.get(area);
  if (cached) return cached;
  const { pond: P, soft } = WORLD_VECTOR;
  const ponds = only(area, 'pond').map((p): WaterBody => ({
    river: false,
    shore: p.shore ?? 'sand',
    shoreWidth: p.shoreWidth ?? P.shore,
    level: 0,
    hit: (x, z) => ({ inside: signedDistance(p.points, x, z), slope: P.slope, depth: p.depth ?? P.depth, dx: 0, dz: 0 }),
  }));
  const rivers = only(area, 'river').map((r): WaterBody => {
    const path = riverPath(r);
    const shoreWidth = r.shoreWidth ?? WORLD_VECTOR.river.shore;
    const reach = Math.max(P.slope, shoreWidth + soft) + 0.5;
    const hit = (x: number, z: number): WaterHit | null => {
      const h = riverHit(path, x, z, reach);
      return h ? { ...h, slope: Math.min(P.slope, h.half * WORLD_VECTOR.river.bank) } : null;
    };
    return { river: true, shore: r.shore ?? 'sand', shoreWidth, level: 0, hit };
  });
  const { coast: C } = WORLD_VECTOR;
  const seas = only(area, 'coast').map((c): WaterBody => ({
    river: false,
    shore: 'sand',
    shoreWidth: c.beach ?? C.beach,
    level: Math.max(c.beach ?? C.beach, HILL.shore),
    hit: (x, z) => ({
      inside: -signedDistance(c.points, x, z, C.reach),
      slope: c.shelf ?? C.shelf,
      depth: c.depth ?? C.depth,
      dx: 0,
      dz: 0,
    }),
  }));
  const out = [...ponds, ...rivers, ...seas];
  waterCache.set(area, out);
  return out;
}

export function riverFlow(area: VectorArea, x: number, z: number): { x: number; z: number } | null {
  let best: WaterHit | null = null;
  for (const w of watersOf(area)) {
    if (!w.river) continue;
    const hit = w.hit(x, z);
    if (hit && hit.inside > 0 && (!best || hit.inside > best.inside)) best = hit;
  }
  return best ? { x: best.dx * WATER.flow.speed, z: best.dz * WATER.flow.speed } : null;
}

export const inWater = (area: VectorArea, x: number, z: number): boolean => watersOf(area).some((w) => (w.hit(x, z)?.inside ?? -1) > 0);

const easeIn = (t: number): number => Math.min(1, Math.max(0, t)) ** 2;
const shelve = (t: number): number => {
  const u = Math.min(1, Math.max(0, t));
  return (u + u * u * (3 - 2 * u)) / 2;
};

export function baseHeight(area: VectorArea, x: number, z: number): number {
  let h = plateauLevel(area, x, z);
  const { slope } = WORLD_VECTOR.pond;
  for (const w of watersOf(area)) {
    const hit = w.hit(x, z);
    if (!hit || hit.inside < -slope) continue;
    const d = hit.inside;
    const bed =
      d < 0 ? h + WATER.surface * easeIn((d + slope) / slope) : h + WATER.surface - (hit.depth + WATER.surface) * shelve(d / hit.slope);
    h = Math.min(h, bed);
  }
  return h;
}

const dryness = (area: VectorArea, x: number, z: number): number =>
  watersOf(area).reduce((dry, w) => {
    const d = w.hit(x, z)?.inside;
    return d === undefined || w.level <= 0 ? dry : Math.min(dry, 1 - smoothstep(-w.level, 0, d));
  }, 1);

export const hillLift = (area: VectorArea, x: number, z: number): number => {
  const lift = only(area, 'hill').reduce(
    (sum, hl) => sum + hl.height * hillShape(Math.hypot((x - hl.x) / hl.rx, (z - hl.z) / hl.rz), hl.flat ?? HILL.flat),
    0,
  );
  return lift === 0 ? 0 : lift * dryness(area, x, z) * uncarved(area, x, z);
};

type Surface = Shape<'patch'> | Shape<'path'>;

const isHard = (s: Surface) => !(GROUND.organic as readonly GroundLayer[]).includes(s.material);

const layered = new WeakMap<VectorArea, Surface[]>();

export function surfaceOrder(area: VectorArea): Surface[] {
  const cached = layered.get(area);
  if (cached) return cached;
  const all: Surface[] = [...only(area, 'patch'), ...only(area, 'path')];
  const order = [...all.filter((s) => !isHard(s)), ...all.filter(isHard)];
  layered.set(area, order);
  return order;
}

export function paintAt(area: VectorArea, x: number, z: number): Float32Array {
  const w = new Float32Array(LAYER_COUNT);
  w[layerOf(area.base)] = 1;
  const paint = (layer: number, cover: number) => {
    if (cover <= 0) return;
    for (let k = 0; k < LAYER_COUNT; k++) w[k] = (w[k] ?? 0) * (1 - cover);
    w[layer] = (w[layer] ?? 0) + cover;
  };
  const { soft, flowers } = WORLD_VECTOR;
  const inside = (points: readonly Point[], edge: number = soft) => smoothstep(-edge, edge, signedDistance(points, x, z));
  for (const f of only(area, 'flowers')) {
    const n = valueNoise(x / flowers.size, z / flowers.size, flowers.seed) * 0.5 + 0.5;
    const cut = 1 - f.density;
    paint(layerOf('grass_flowers'), smoothstep(cut - flowers.soft, cut + flowers.soft, n) * (f.points ? inside(f.points) : 1));
  }
  for (const s of surfaceOrder(area))
    paint(
      layerOf(s.material),
      s.kind === 'patch' ? inside(s.points, s.soft) : smoothstep(-soft, soft, s.width / 2 - lineDistance(s.points, x, z)),
    );
  for (const w of watersOf(area)) {
    const d = w.hit(x, z)?.inside;
    if (d === undefined) continue;
    paint(layerOf(w.shore), smoothstep(-w.shoreWidth - soft, -w.shoreWidth + soft, d));
    paint(layerOf('water'), smoothstep(0.6 - soft, 0.6 + soft, d));
  }
  return w;
}

export function topTwo(w: Float32Array): [number, number, number] {
  let a = 0;
  for (let k = 1; k < w.length; k++) if ((w[k] ?? 0) > (w[a] ?? 0)) a = k;
  let b = a;
  for (let k = 0; k < w.length; k++) if (k !== a && (b === a || (w[k] ?? 0) > (w[b] ?? 0))) b = k;
  const wa = w[a] ?? 0;
  const wb = w[b] ?? 0;
  return wb > 0 ? [a, b, Math.round((wb / (wa + wb)) * 255)] : [a, a, 0];
}

export function ledgeBand(field: Heightfield, ramps: readonly Rect[], cliff: Uint8Array): Uint8Array {
  const out = new Uint8Array(field.cols * field.rows);
  const { cell } = field;
  const { reach, stairs } = WORLD_VECTOR.ledge;
  const near = Math.ceil(reach / cell);
  for (let j = 0; j < field.rows; j++)
    for (let i = 0; i < field.cols; i++) {
      if (cliff[j * field.cols + i] !== 1) continue;
      const x = (i + 0.5) * cell;
      const z = (j + 0.5) * cell;
      if (ramps.some((r) => x >= r.x - stairs && x <= r.x + r.w + stairs && z >= r.y - stairs && z <= r.y + r.h + stairs)) continue;
      let lo = Infinity;
      let hi = -Infinity;
      for (let dj = -near; dj <= near + 1; dj++)
        for (let di = -near; di <= near + 1; di++) {
          const h = sampleAt(field, i + di, j + dj);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
      out[j * field.cols + i] = Math.min(255, Math.max(1, Math.round((hi - lo) * LEDGE_SCALE)));
    }
  return out;
}

export function bakeFlow(area: VectorArea, terrain: readonly string[]): Int8Array {
  const { width: W, height: H } = area;
  const fx = new Float32Array(W * H);
  const fz = new Float32Array(W * H);
  const done = new Uint8Array(W * H);
  const coasts = only(area, 'coast');
  const calm = (x: number, z: number) =>
    coasts.length === 0
      ? 1
      : 1 -
        smoothstep(0, WORLD_VECTOR.coast.mouth, Math.min(...coasts.map((c) => -signedDistance(c.points, x, z, WORLD_VECTOR.coast.reach))));
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      const i = ty * W + tx;
      if (terrain[i] !== 'water') continue;
      const f = riverFlow(area, tx + 0.5, ty + 0.5);
      if (!f) continue;
      const k = calm(tx + 0.5, ty + 0.5);
      fx[i] = f.x * k;
      fz[i] = f.z * k;
      done[i] = 1;
    }
  for (let pass = 1; pass <= WORLD_VECTOR.river.fade; pass++) {
    const fresh: [number, number, number][] = [];
    for (let i = 0; i < W * H; i++) {
      if (done[i] || terrain[i] !== 'water') continue;
      const tx = i % W;
      const ty = (i - tx) / W;
      let x = 0;
      let z = 0;
      let k = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = tx + dx;
          const ny = ty + dy;
          const j = ny * W + nx;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H || !done[j]) continue;
          x += fx[j] ?? 0;
          z += fz[j] ?? 0;
          k++;
        }
      if (k > 0) fresh.push([i, (x / k) * 0.5, (z / k) * 0.5]);
    }
    for (const [i, x, z] of fresh) {
      fx[i] = x;
      fz[i] = z;
      done[i] = 1;
    }
  }
  const out = new Int8Array(W * H * 2);
  const scale = WORLD_VECTOR.river.flowScale;
  const q = (v: number) => Math.max(-127, Math.min(127, Math.round(v * scale)));
  for (let i = 0; i < W * H; i++) {
    out[i * 2] = q(fx[i] ?? 0);
    out[i * 2 + 1] = q(fz[i] ?? 0);
  }
  return out;
}

export function riverIssues(area: VectorArea): string[] {
  const rivers = only(area, 'river');
  const ponds = only(area, 'pond');
  const wet = (k: number, x: number, z: number) => rivers.some((o, j) => j !== k && (riverHit(riverPath(o), x, z, 0)?.inside ?? -1) > 0);
  const edge = (e: { x: number; z: number; half: number }) =>
    e.x - e.half <= 0 || e.z - e.half <= 0 || e.x + e.half >= area.width || e.z + e.half >= area.height;
  const pondAt = (x: number, z: number) => ponds.filter((p) => insidePolygon(p.points, x, z));
  const fed = (k: number, p: Shape<'pond'>) =>
    p.spring === true ||
    rivers.some((o, j) => {
      const m = riverMouth(o);
      return j !== k && insidePolygon(p.points, m.x, m.z);
    });
  return rivers.flatMap((r, k) => {
    const m = riverMouth(r);
    const h = riverHead(r);
    const out: string[] = [];
    const sea = only(area, 'coast').some((c) => !insidePolygon(c.points, m.x, m.z));
    if (!edge(m) && pondAt(m.x, m.z).length === 0 && !wet(k, m.x, m.z) && !sea)
      out.push(
        `sungai #${String(k + 1)} buntu di (${m.x.toFixed(1)}, ${m.z.toFixed(1)}): hilirnya harus sampai tepi peta, kolam/danau, laut, atau sungai lain`,
      );
    if (!edge(h) && !wet(k, h.x, h.z) && !pondAt(h.x, h.z).some((p) => fed(k, p)))
      out.push(
        `sungai #${String(k + 1)} muncul begitu saja di (${h.x.toFixed(1)}, ${h.z.toFixed(1)}): hulunya harus mata air, danau yang dialiri, atau sungai lain`,
      );
    return out;
  });
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export interface AutoBridge extends Box {
  style: string;
  angle: number;
  length: number;
  width: number;
}

export function autoBridges(area: VectorArea, taken: readonly Box[]): { bridges: AutoBridge[] } {
  const rivers = watersOf(area).filter((w) => w.river);
  const bridges: AutoBridge[] = [];
  const { landing, minWidth } = BRIDGE;
  const wet = (x: number, z: number) => rivers.some((w) => (w.hit(x, z)?.inside ?? -1) > 0);
  for (const p of only(area, 'path'))
    for (let k = 0; k < p.points.length - 1; k++) {
      const [ax = 0, az = 0] = p.points[k] ?? [];
      const [bx = 0, bz = 0] = p.points[k + 1] ?? [];
      const len = Math.hypot(bx - ax, bz - az);
      if (len === 0) continue;
      const ux = (bx - ax) / len;
      const uz = (bz - az) / len;
      const step = WORLD_VECTOR.river.sample;
      let from = -1;
      for (let d = 0; d <= len + step; d += step) {
        const t = Math.min(d, len);
        const inside = d <= len && wet(ax + ux * t, az + uz * t);
        if (inside && from < 0) from = t;
        if (inside || from < 0) continue;
        const mid = (from + t) / 2;
        const length = t - from + landing * 2;
        from = -1;
        const width = Math.max(p.width, minWidth);
        const angle = Math.atan2(uz, ux);
        const rect: Box = bridgeBox(ax + ux * mid, az + uz * mid, length, width, angle);
        if ([...taken, ...bridges].some((b) => overlaps(b, rect))) continue;
        const style = ['asphalt', 'paving', 'stone'].includes(p.material) ? 'concrete' : 'wood';
        bridges.push({ ...rect, style, angle, length, width });
      }
    }
  return { bridges };
}

export interface AutoFall extends Box {
  dir: 'n' | 's' | 'e' | 'w';
}

export function autoWaterfalls(area: VectorArea, grid: Pick<LogicGrid, 'terrain' | 'heights'>): { falls: AutoFall[]; issues: string[] } {
  const falls: AutoFall[] = [];
  const issues: string[] = [];
  const W = area.width;
  const tile = (x: number, z: number) => ({ tx: Math.floor(x), ty: Math.floor(z) });
  const wet = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < W && ty < area.height && grid.terrain[ty * W + tx] === 'water';
  const level = (tx: number, ty: number) => grid.heights[ty * W + tx] ?? 0;
  const plateaus = only(area, 'plateau');
  only(area, 'river').forEach((r, k) => {
    const path = riverPath(r);
    for (let j = 0; j < path.x.length - 1; j++) {
      const ax = path.x[j] ?? 0;
      const az = path.z[j] ?? 0;
      const bx = path.x[j + 1] ?? 0;
      const bz = path.z[j + 1] ?? 0;
      const a = tile(ax, az);
      const b = tile(bx, bz);
      if ((a.tx === b.tx && a.ty === b.ty) || !wet(a.tx, a.ty) || !wet(b.tx, b.ty)) continue;
      if (level(a.tx, a.ty) <= level(b.tx, b.ty)) continue;
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const cliff = Math.max(
        leveled(r) ? 1 : 0,
        ...plateaus.filter((p) => Math.abs(signedDistance(p.points, mx, mz)) < WORLD_VECTOR.fall.near).map((p) => cliffness(p, mx, mz)),
      );
      if (cliff < 0.5) {
        issues.push(
          `sungai #${String(k + 1)} turun tingkat lewat lereng di (${mx.toFixed(1)}, ${mz.toFixed(1)}): turunan sungai harus lewat tebing (jadi curug)`,
        );
        continue;
      }
      const dx = b.tx - a.tx;
      const dz = b.ty - a.ty;
      const horizontal = dz === 0 || (dx !== 0 && Math.abs(bx - ax) >= Math.abs(bz - az));
      const half = path.half[j] ?? 1;
      const fall: AutoFall = horizontal
        ? dx > 0
          ? { dir: 'e', x: b.tx - 1, y: mz - half, w: 1, h: half * 2 }
          : { dir: 'w', x: a.tx, y: mz - half, w: 1, h: half * 2 }
        : dz > 0
          ? { dir: 's', x: mx - half, y: b.ty - 1, w: half * 2, h: 1 }
          : { dir: 'n', x: mx - half, y: a.ty, w: half * 2, h: 1 };
      falls.push(fall);
    }
  });
  return { falls, issues };
}

const autoProps = (b: AutoBridge): Record<string, string | number | boolean> => ({
  style: b.style,
  auto: true,
  rails: true,
  angle: b.angle,
  length: b.length,
  width: b.width,
});
const fallProps = (dir: string): Record<string, string | number | boolean> => ({ dir, auto: true });

export interface BakeResult {
  baked: BakedArea | null;
  issues: string[];
}

export function seaGrid(area: VectorArea, terrain: readonly string[]): Uint8Array {
  const coasts = only(area, 'coast');
  const out = new Uint8Array(area.width * area.height);
  if (coasts.length === 0) return out;
  terrain.forEach((t, i) => {
    if (t !== 'water') return;
    const x = (i % area.width) + 0.5;
    const z = Math.floor(i / area.width) + 0.5;
    const d = Math.min(...coasts.map((c) => -signedDistance(c.points, x, z, WORLD_VECTOR.coast.reach)));
    if (d > 0) out[i] = Math.min(255, Math.max(1, Math.round(d)));
  });
  return out;
}

export interface LogicGrid {
  terrain: string[];
  heights: number[];
  farmable: boolean[];
}

export function logicGrid(
  whole: VectorArea,
  local: (x: number, z: number) => VectorArea = localAreas(whole),
  z0 = 0,
  z1 = whole.height,
): LogicGrid {
  const terrain: string[] = [];
  const heights: number[] = [];
  const farmable: boolean[] = [];
  for (let ty = z0; ty < z1; ty++)
    for (let tx = 0; tx < whole.width; tx++) {
      const x = tx + 0.5;
      const z = ty + 0.5;
      const area = local(x, z);
      const water = inWater(area, x, z);
      const [top] = topTwo(paintAt(area, x, z));
      const farm = only(area, 'field').some((f) => x >= f.x && x < f.x + f.w && z >= f.y && z < f.y + f.h);
      terrain.push(water ? 'water' : farm ? 'tilled' : (GROUND_LAYERS[top] ?? 'grass'));
      heights.push(Math.round(plateauLevel(area, x, z) / HEIGHT_STEP));
      farmable.push(farm);
    }
  return { terrain, heights, farmable };
}

export function aroundWater(area: Pick<AreaData, 'width' | 'height' | 'terrain'>, flat: Uint8Array): Uint8Array {
  const out = flat.slice();
  for (let y = 0; y < area.height; y++)
    for (let x = 0; x < area.width; x++) {
      if (!wetTile(area.terrain, y * area.width + x)) continue;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < area.width && ny < area.height) out[ny * area.width + nx] = 1;
        }
    }
  return out;
}

export function dominantAt(area: VectorArea, x: number, z: number): GroundLayer {
  const w = paintAt(area, x, z);
  let best = 0;
  for (let k = 1; k < w.length; k++) if ((w[k] ?? 0) > (w[best] ?? 0)) best = k;
  return GROUND_LAYERS[best] ?? 'grass';
}

export function sealed(area: VectorArea): VectorArea {
  const patches = sealGaps(lotsOf(area.objects, area.collisions), (x, z) => dominantAt(area, x, z));
  return patches.length === 0 ? area : { ...area, shapes: [...area.shapes, ...patches] };
}

export interface Band {
  z0: number;
  z1: number;
  terrain: Uint8Array;
  levels: Int16Array;
  farmable: Uint8Array;
  ground: Float32Array;
  splat: Uint8Array;
  cliff: Uint8Array;
}

const nearCliff = (area: VectorArea, x: number, z: number): boolean =>
  only(area, 'plateau').some((p) => {
    const { band } = WORLD_VECTOR.ledge;
    const d = signedDistance(p.points, x, z);
    const w = (p.edge === 'cliff' ? p.width : undefined) ?? WORLD_VECTOR.edge.cliff;
    return d <= band && d >= -w - band && cliffness(p, x, z) >= 0.5;
  });

export function bakeBand(area: VectorArea, z0 = 0, z1 = area.height): Band {
  const local = localAreas(area);
  const { cell } = TERRAIN_SHAPE;
  const cols = Math.round(area.width / cell);
  const [r0, r1] = [Math.round(z0 / cell), Math.round(z1 / cell)];
  const last = z1 === area.height ? r1 + 1 : r1;
  const grid = logicGrid(area, local, z0, z1);
  const ground = new Float32Array((cols + 1) * (last - r0));
  const splat = new Uint8Array(ground.length * 3);
  const cliff = new Uint8Array(cols * (r1 - r0));
  for (let j = r0; j < last; j++)
    for (let i = 0; i <= cols; i++) {
      const [x, z] = [i * cell, j * cell];
      const at = local(x, z);
      const k = (j - r0) * (cols + 1) + i;
      ground[k] = baseHeight(at, x, z) + hillLift(at, x, z);
      splat.set(topTwo(paintAt(at, x, z)), k * 3);
      if (j < r1 && i < cols && nearCliff(local(x + cell / 2, z + cell / 2), x + cell / 2, z + cell / 2)) cliff[(j - r0) * cols + i] = 1;
    }
  return {
    z0,
    z1,
    terrain: Uint8Array.from(grid.terrain, layerOf),
    levels: Int16Array.from(grid.heights),
    farmable: Uint8Array.from(grid.farmable, Number),
    ground,
    splat,
    cliff,
  };
}

export function joinBands(area: Pick<VectorArea, 'width' | 'height'>, parts: readonly Band[]): Band {
  const { cell } = TERRAIN_SHAPE;
  const [cols, rows] = [Math.round(area.width / cell), Math.round(area.height / cell)];
  const out: Band = {
    z0: 0,
    z1: area.height,
    terrain: new Uint8Array(area.width * area.height),
    levels: new Int16Array(area.width * area.height),
    farmable: new Uint8Array(area.width * area.height),
    ground: new Float32Array((cols + 1) * (rows + 1)),
    splat: new Uint8Array((cols + 1) * (rows + 1) * 3),
    cliff: new Uint8Array(cols * rows),
  };
  for (const p of parts) {
    const r0 = Math.round(p.z0 / cell);
    out.terrain.set(p.terrain, p.z0 * area.width);
    out.levels.set(p.levels, p.z0 * area.width);
    out.farmable.set(p.farmable, p.z0 * area.width);
    out.ground.set(p.ground, r0 * (cols + 1));
    out.splat.set(p.splat, r0 * (cols + 1) * 3);
    out.cliff.set(p.cliff, r0 * cols);
  }
  return out;
}

export const prepare = (input: unknown): VectorArea => sealed(vectorAreaSchema.parse(input));

export function bakeVector(input: unknown, bands?: Band): BakeResult {
  const parsed = vectorAreaSchema.safeParse(input);
  if (!parsed.success) return { baked: null, issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const area = sealed(parsed.data);
  const whole = bands ?? bakeBand(area);
  const issues: string[] = [];
  let next = Math.max(0, ...area.objects.map((o) => o.id ?? 0)) + 1;
  const auto = autoBridges(
    area,
    area.objects.filter((o) => o.kind === 'bridge'),
  );
  const objects = [
    ...area.objects.map((o) => ({ ...o, id: o.id ?? next++ })),
    ...auto.bridges.map((b) => ({
      id: next++,
      kind: 'bridge' as const,
      name: '',
      x: b.x,
      y: b.y,
      w: b.w,
      h: b.h,
      props: autoProps(b),
    })),
  ];
  const grid: LogicGrid = {
    terrain: Array.from(whole.terrain, (t) => GROUND_LAYERS[t] ?? 'grass'),
    heights: Array.from(whole.levels),
    farmable: Array.from(whole.farmable, (f) => f === 1),
  };
  const cascade = autoWaterfalls(area, grid);
  objects.push(
    ...cascade.falls.map(({ dir, ...r }) => ({ id: next++, kind: 'waterfall' as const, name: '', ...r, props: fallProps(dir) })),
  );
  issues.push(...cascade.issues);
  const collisions = [...area.collisions];
  for (const o of objects)
    for (const key of OBJECT_RULES[o.kind])
      if (o.props[key] === undefined || o.props[key] === '')
        issues.push(`objek #${String(o.id)} (${o.kind}) wajib punya properti "${key}"`);
  for (const o of objects)
    if (o.kind === 'decor' && !(DECOR_TYPES as readonly unknown[]).includes(o.props.type))
      issues.push(`objek #${String(o.id)} (decor) jenis tidak dikenal: "${String(o.props.type)}"`);
  if (!objects.some((o) => o.kind === 'spawn')) issues.push('area wajib punya minimal satu objek spawn');
  issues.push(...riverIssues(area));
  if (only(area, 'hill').length > 0 && objects.some((o) => o.kind === 'hill'))
    issues.push('bukit ditulis sebagai bentuk "hill", bukan objek');
  const ground: AreaData = {
    id: area.id,
    width: area.width,
    height: area.height,
    ...grid,
    collisions,
    objects,
    spawns: {},
    settings: area.settings,
  };
  const ramps = rampsOf(ground);
  const cell = TERRAIN_SHAPE.cell;
  const field = bakeHeights({
    width: area.width,
    height: area.height,
    cell,
    level: () => 0,
    lift: () => 0,
    override: (x, z) => {
      const ramp = ramps.find((r) => x >= r.x && x <= r.x + r.w && z >= r.y && z <= r.y + r.h);
      if (ramp) return ramp.base + rampProgress(ramp, x, z) * ramp.rise + hillLift(area, x, z);
      return whole.ground[Math.round(z / cell) * (Math.round(area.width / cell) + 1) + Math.round(x / cell)] ?? 0;
    },
    flat: aroundWater(ground, flatTiles(ground)),
    relief: reliefOf(ground),
    seed: seedOf(area.id),
  });
  const { splat } = whole;
  const per = Math.round(WORLD_VECTOR.chunk / cell);
  const chunks: BakedArea['chunks'] = [];
  for (let cz = 0; cz * per < field.rows; cz++)
    for (let cx = 0; cx * per < field.cols; cx++) {
      const i0 = cx * per;
      const j0 = cz * per;
      const cols = Math.min(per, field.cols - i0);
      const rows = Math.min(per, field.rows - j0);
      const h = new Float32Array((cols + 1) * (rows + 1));
      const s = new Uint8Array((cols + 1) * (rows + 1) * 3);
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= cols; i++) {
          const src = (j0 + j) * (field.cols + 1) + i0 + i;
          const dst = j * (cols + 1) + i;
          h[dst] = flat(field.data)[src] ?? 0;
          s.set(splat.subarray(src * 3, src * 3 + 3), dst * 3);
        }
      chunks.push({ cx, cz, cols, rows, heights: toBase64(bytesOf(h)), splat: toBase64(s) });
    }
  const palette = [...GROUND_LAYERS] as string[];
  const baked: BakedArea = {
    version: 1,
    id: area.id,
    width: area.width,
    height: area.height,
    cell,
    chunk: WORLD_VECTOR.chunk,
    layers: palette,
    settings: only(area, 'coast').length > 0 ? { ...area.settings, sea: true } : area.settings,
    grid: {
      terrain: toBase64(Uint8Array.from(grid.terrain, (t) => palette.indexOf(t))),
      levels: toBase64(bytesOf(Int16Array.from(grid.heights))),
      farmable: toBase64(Uint8Array.from(grid.farmable, Number)),
      ledges: toBase64(ledgeBand(field, ramps, whole.cliff)),
      flow: toBase64(bytesOf(bakeFlow(area, grid.terrain))),
      sea: toBase64(seaGrid(area, grid.terrain)),
    },
    chunks,
    collisions,
    objects,
  };
  return { baked: issues.length === 0 ? baked : null, issues };
}
