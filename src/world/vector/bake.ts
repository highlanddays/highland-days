import { GROUND_LAYERS } from '../../config/ground';
import { HEIGHT_STEP, HILL, OBJECT_RULES, TERRAIN_SHAPE, WATER, WORLD_VECTOR } from '../../config/world';
import { bakeHeights, sampleAt, valueNoise, type Heightfield } from '../map/height';
import { LEDGE_SCALE, flatTiles, hillShape, rampProgress, rampsOf, reliefOf, seedOf, type AreaData, type Rect } from '../map/logic';
import { insidePolygon, lineDistance, signedDistance, smoothstep, type Point } from './geometry';
import { bytesOf, toBase64 } from './codec';
import { vectorAreaSchema, type BakedArea, type VectorArea, type VectorShape } from './schema';

type Shape<K extends VectorShape['kind']> = Extract<VectorShape, { kind: K }>;

export const LAYER_COUNT = GROUND_LAYERS.length;
const layerOf = (name: string) => Math.max(0, GROUND_LAYERS.indexOf(name as (typeof GROUND_LAYERS)[number]));

const only = <K extends VectorShape['kind']>(area: VectorArea, kind: K): Shape<K>[] =>
  area.shapes.filter((s): s is Shape<K> => s.kind === kind);

export function cliffness(p: Shape<'plateau'>, x: number, z: number): number {
  let c = p.edge === 'cliff' ? 1 : 0;
  const blend = WORLD_VECTOR.edgeBlend;
  for (const e of p.edges ?? []) {
    const m = smoothstep(-blend, blend, signedDistance(e.points, x, z));
    c += ((e.edge === 'cliff' ? 1 : 0) - c) * m;
  }
  return c;
}

export function plateauLevel(area: VectorArea, x: number, z: number): number {
  let h = 0;
  for (const p of [...only(area, 'plateau')].sort((a, b) => a.height - b.height)) {
    const d = signedDistance(p.points, x, z);
    const c = cliffness(p, x, z);
    const width = (kind: 'slope' | 'cliff') => (p.edge === kind ? p.width : undefined) ?? WORLD_VECTOR.edge[kind];
    const steep = Math.max(0, 1 + d / width('cliff'));
    const gentle = smoothstep(-width('slope'), 0, d);
    const t = d >= 0 ? 1 : gentle + (steep - gentle) * c;
    if (t > 0) h = h + (p.height * HEIGHT_STEP - h) * t;
  }
  return h;
}

export function baseHeight(area: VectorArea, x: number, z: number): number {
  let h = plateauLevel(area, x, z);
  const { slope } = WORLD_VECTOR.pond;
  for (const pond of only(area, 'pond')) {
    const d = signedDistance(pond.points, x, z);
    if (d < -slope) continue;
    const depth = pond.depth ?? WORLD_VECTOR.pond.depth;
    const bed =
      d < 0 ? h + WATER.surface * smoothstep(-slope, 0, d) : h + WATER.surface - (depth + WATER.surface) * smoothstep(0, slope, d);
    h = Math.min(h, bed);
  }
  return h;
}

export const hillLift = (area: VectorArea, x: number, z: number): number =>
  only(area, 'hill').reduce(
    (sum, hl) => sum + hl.height * hillShape(Math.hypot((x - hl.x) / hl.rx, (z - hl.z) / hl.rz), hl.flat ?? HILL.flat),
    0,
  );

export function paintAt(area: VectorArea, x: number, z: number): Float32Array {
  const w = new Float32Array(LAYER_COUNT);
  w[layerOf(area.base)] = 1;
  const paint = (layer: number, cover: number) => {
    if (cover <= 0) return;
    for (let k = 0; k < LAYER_COUNT; k++) w[k] = (w[k] ?? 0) * (1 - cover);
    w[layer] = (w[layer] ?? 0) + cover;
  };
  const { soft, fieldSoft, flowers } = WORLD_VECTOR;
  const inside = (points: readonly Point[], edge: number = soft) => smoothstep(-edge, edge, signedDistance(points, x, z));
  for (const f of only(area, 'flowers')) {
    const n = valueNoise(x / flowers.size, z / flowers.size, flowers.seed) * 0.5 + 0.5;
    const cut = 1 - f.density;
    paint(layerOf('grass_flowers'), smoothstep(cut - flowers.soft, cut + flowers.soft, n) * (f.points ? inside(f.points) : 1));
  }
  for (const p of only(area, 'patch')) paint(layerOf(p.material), inside(p.points));
  for (const f of only(area, 'field'))
    paint(
      layerOf('tilled'),
      inside(
        [
          [f.x, f.y],
          [f.x + f.w, f.y],
          [f.x + f.w, f.y + f.h],
          [f.x, f.y + f.h],
        ],
        fieldSoft,
      ),
    );
  for (const p of only(area, 'path')) paint(layerOf(p.material), smoothstep(-soft, soft, p.width / 2 - lineDistance(p.points, x, z)));
  for (const pond of only(area, 'pond')) {
    const d = signedDistance(pond.points, x, z);
    const shore = pond.shoreWidth ?? WORLD_VECTOR.pond.shore;
    paint(layerOf(pond.shore ?? 'sand'), smoothstep(-shore - soft, -shore + soft, d));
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

export function ledgeBand(area: VectorArea, field: Heightfield, ramps: readonly Rect[]): Uint8Array {
  const out = new Uint8Array(field.cols * field.rows);
  const { cell } = field;
  const { band, reach, stairs } = WORLD_VECTOR.ledge;
  const plateaus = only(area, 'plateau');
  const near = Math.ceil(reach / cell);
  for (let j = 0; j < field.rows; j++)
    for (let i = 0; i < field.cols; i++) {
      const x = (i + 0.5) * cell;
      const z = (j + 0.5) * cell;
      if (ramps.some((r) => x >= r.x - stairs && x <= r.x + r.w + stairs && z >= r.y - stairs && z <= r.y + r.h + stairs)) continue;
      const cliff = plateaus.some((p) => {
        const d = signedDistance(p.points, x, z);
        const w = (p.edge === 'cliff' ? p.width : undefined) ?? WORLD_VECTOR.edge.cliff;
        return d <= band && d >= -w - band && cliffness(p, x, z) >= 0.5;
      });
      if (!cliff) continue;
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

export interface BakeResult {
  baked: BakedArea | null;
  issues: string[];
}

export function logicGrid(area: VectorArea): Pick<AreaData, 'terrain' | 'heights' | 'farmable'> {
  const terrain: string[] = [];
  const heights: number[] = [];
  const farmable: boolean[] = [];
  for (let ty = 0; ty < area.height; ty++)
    for (let tx = 0; tx < area.width; tx++) {
      const x = tx + 0.5;
      const z = ty + 0.5;
      const water = only(area, 'pond').some((p) => insidePolygon(p.points, x, z));
      const [top] = topTwo(paintAt(area, x, z));
      terrain.push(water ? 'water' : (GROUND_LAYERS[top] ?? 'grass'));
      heights.push(Math.round(plateauLevel(area, x, z) / HEIGHT_STEP));
      farmable.push(only(area, 'field').some((f) => x >= f.x && x < f.x + f.w && z >= f.y && z < f.y + f.h));
    }
  return { terrain, heights, farmable };
}

export function aroundWater(area: Pick<AreaData, 'width' | 'height' | 'terrain'>, flat: Uint8Array): Uint8Array {
  const out = flat.slice();
  for (let y = 0; y < area.height; y++)
    for (let x = 0; x < area.width; x++) {
      if (area.terrain[y * area.width + x] !== 'water') continue;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < area.width && ny < area.height) out[ny * area.width + nx] = 1;
        }
    }
  return out;
}

export function bakeVector(input: unknown): BakeResult {
  const parsed = vectorAreaSchema.safeParse(input);
  if (!parsed.success) return { baked: null, issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const area = parsed.data;
  const issues: string[] = [];
  let next = Math.max(0, ...area.objects.map((o) => o.id ?? 0)) + 1;
  const objects = area.objects.map((o) => ({ ...o, id: o.id ?? next++ }));
  for (const o of objects)
    for (const key of OBJECT_RULES[o.kind])
      if (o.props[key] === undefined || o.props[key] === '')
        issues.push(`objek #${String(o.id)} (${o.kind}) wajib punya properti "${key}"`);
  if (!objects.some((o) => o.kind === 'spawn')) issues.push('area wajib punya minimal satu objek spawn');
  if (only(area, 'hill').length > 0 && objects.some((o) => o.kind === 'hill'))
    issues.push('bukit ditulis sebagai bentuk "hill", bukan objek');
  const grid = logicGrid(area);
  const ground: AreaData = {
    id: area.id,
    width: area.width,
    height: area.height,
    ...grid,
    collisions: area.collisions,
    objects,
    spawns: {},
    settings: area.settings,
    tileset: { image: '', columns: 1, rows: 1, terrainTiles: {} },
  };
  const ramps = rampsOf(ground);
  const cell = TERRAIN_SHAPE.cell;
  const field = bakeHeights({
    width: area.width,
    height: area.height,
    cell,
    level: () => 0,
    lift: (x, z) => hillLift(area, x, z),
    override: (x, z) => {
      const ramp = ramps.find((r) => x >= r.x && x <= r.x + r.w && z >= r.y && z <= r.y + r.h);
      return ramp ? ramp.base + rampProgress(ramp, x, z) * ramp.rise : baseHeight(area, x, z);
    },
    flat: aroundWater(ground, flatTiles(ground)),
    relief: reliefOf(ground),
    seed: seedOf(area.id),
  });
  const splat = new Uint8Array((field.cols + 1) * (field.rows + 1) * 3);
  for (let j = 0; j <= field.rows; j++)
    for (let i = 0; i <= field.cols; i++) splat.set(topTwo(paintAt(area, i * cell, j * cell)), (j * (field.cols + 1) + i) * 3);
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
          h[dst] = field.data[src] ?? 0;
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
    settings: area.settings,
    grid: {
      terrain: toBase64(Uint8Array.from(grid.terrain, (t) => palette.indexOf(t))),
      levels: toBase64(bytesOf(Int8Array.from(grid.heights))),
      farmable: toBase64(Uint8Array.from(grid.farmable, Number)),
      ledges: toBase64(ledgeBand(area, field, ramps)),
    },
    chunks,
    collisions: area.collisions,
    objects,
  };
  return { baked: issues.length === 0 ? baked : null, issues };
}
