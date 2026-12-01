import { WATER } from '../../config/world';
import type { AreaData } from '../map/logic';

type Surface = Pick<AreaData, 'width' | 'height' | 'heights' | 'terrain'> & Partial<Pick<AreaData, 'flow'>>;

export interface FlowField {
  width: number;
  height: number;
  x: Float32Array;
  z: Float32Array;
  body: Int32Array;
}

export interface Flow {
  x: number;
  z: number;
}

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const RING = [...STEPS, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

export interface FlowOptions {
  speed?: number;
  steep?: number;
  smoothing?: number;
}

export function flowField(area: Surface, options: FlowOptions = {}): FlowField {
  const { speed = WATER.flow.speed, steep = WATER.flow.steep, smoothing = WATER.flow.smoothing } = options;
  const { width: W, height: H } = area;
  const size = W * H;
  const field: FlowField = {
    width: W,
    height: H,
    x: new Float32Array(size),
    z: new Float32Array(size),
    body: new Int32Array(size).fill(-1),
  };
  const level = (i: number) => area.heights[i] ?? 0;
  const isWater = (i: number) => area.terrain[i] === 'water';
  const around = (i: number, steps: readonly (readonly [number, number])[]) => {
    const x = i % W;
    const y = (i - x) / W;
    const out: { i: number; dx: number; dz: number }[] = [];
    for (const [dx, dz] of steps) {
      const nx = x + dx;
      const ny = y + dz;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H) out.push({ i: ny * W + nx, dx, dz });
    }
    return out;
  };
  const outward = (i: number): Flow => {
    const x = i % W;
    const y = (i - x) / W;
    return { x: (x === W - 1 ? 1 : 0) - (x === 0 ? 1 : 0), z: (y === H - 1 ? 1 : 0) - (y === 0 ? 1 : 0) };
  };
  const onEdge = (i: number) => {
    const o = outward(i);
    return o.x !== 0 || o.z !== 0;
  };
  const distances = (id: number, sources: number[]) => {
    const dist = new Map<number, number>(sources.map((s) => [s, 0]));
    const queue = [...sources];
    for (const at of queue) {
      const d = dist.get(at) ?? 0;
      for (const n of around(at, STEPS))
        if (field.body[n.i] === id && !dist.has(n.i)) {
          dist.set(n.i, d + 1);
          queue.push(n.i);
        }
    }
    return dist;
  };

  let bodies = 0;
  for (let start = 0; start < size; start++) {
    if (!isWater(start) || field.body[start] !== -1) continue;
    const id = bodies++;
    const tiles = [start];
    field.body[start] = id;
    for (const tile of tiles)
      for (const n of around(tile, STEPS))
        if (isWater(n.i) && field.body[n.i] === -1) {
          field.body[n.i] = id;
          tiles.push(n.i);
        }
    tiles.sort((a, b) => a - b);
    const baked = area.flow;
    if (baked) {
      for (const t of tiles) {
        field.x[t] = baked[t * 2] ?? 0;
        field.z[t] = baked[t * 2 + 1] ?? 0;
      }
      continue;
    }

    const edges = tiles.filter(onEdge);
    const varied = tiles.some((t) => level(t) !== level(start));
    if (edges.length === 0 && !varied) continue;
    const outlets = edges.length > 0 ? edges : tiles;
    const low = Math.min(...outlets.map(level));
    const pool = new Set(outlets.filter((t) => level(t) === low));
    const top = tiles.reduce((best, t) => (level(t) > level(best) ? t : best), start);
    const fromTop = distances(id, [top]);
    const far = [...pool].reduce((best, t) => ((fromTop.get(t) ?? 0) > (fromTop.get(best) ?? 0) ? t : best));
    const sink = [far];
    const inSink = new Set(sink);
    for (const tile of sink)
      for (const n of around(tile, RING))
        if (pool.has(n.i) && !inSink.has(n.i)) {
          inSink.add(n.i);
          sink.push(n.i);
        }
    const dist = distances(id, sink);

    const vx = new Map<number, number>();
    const vz = new Map<number, number>();
    for (const t of tiles) {
      const d = dist.get(t) ?? 0;
      let x = 0;
      let z = 0;
      for (const n of around(t, STEPS))
        if (field.body[n.i] === id && (dist.get(n.i) ?? 0) < d) {
          x += n.dx;
          z += n.dz;
        }
      if (inSink.has(t) && edges.length > 0) {
        const o = outward(t);
        x += o.x;
        z += o.z;
      }
      vx.set(t, x);
      vz.set(t, z);
    }
    for (let pass = 0; pass < smoothing; pass++) {
      const nx = new Map<number, number>();
      const nz = new Map<number, number>();
      for (const t of tiles) {
        let x = vx.get(t) ?? 0;
        let z = vz.get(t) ?? 0;
        let k = 1;
        for (const n of around(t, STEPS))
          if (field.body[n.i] === id) {
            x += vx.get(n.i) ?? 0;
            z += vz.get(n.i) ?? 0;
            k++;
          }
        nx.set(t, x / k);
        nz.set(t, z / k);
      }
      for (const t of tiles) {
        vx.set(t, nx.get(t) ?? 0);
        vz.set(t, nz.get(t) ?? 0);
      }
    }
    for (const t of tiles) {
      const x = vx.get(t) ?? 0;
      const z = vz.get(t) ?? 0;
      const len = Math.hypot(x, z);
      if (len < 1e-6) continue;
      const s = (speed * (1 + steep * (level(t) - low))) / len;
      field.x[t] = x * s;
      field.z[t] = z * s;
    }
  }
  return field;
}

const clampTile = (n: number, max: number) => Math.min(max - 1, Math.max(0, Math.floor(n)));

export function flowAt(field: FlowField, x: number, z: number): Flow {
  const i = clampTile(z, field.height) * field.width + clampTile(x, field.width);
  return { x: field.x[i] ?? 0, z: field.z[i] ?? 0 };
}

export function cornerFlow(field: FlowField, tx: number, ty: number, cx: number, cy: number): Flow {
  const own = field.body[ty * field.width + tx] ?? -1;
  let x = 0;
  let z = 0;
  let k = 0;
  for (let y = cy - 1; y <= cy; y++)
    for (let xx = cx - 1; xx <= cx; xx++) {
      if (xx < 0 || y < 0 || xx >= field.width || y >= field.height) continue;
      const i = y * field.width + xx;
      if (field.body[i] !== own) continue;
      x += field.x[i] ?? 0;
      z += field.z[i] ?? 0;
      k++;
    }
  return k === 0 ? { x: 0, z: 0 } : { x: x / k, z: z / k };
}

export function smoothFlow(field: FlowField, x: number, z: number): Flow {
  const fx = x - 0.5;
  const fz = z - 0.5;
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const tx = fx - x0;
  const tz = fz - z0;
  let sx = 0;
  let sz = 0;
  let sw = 0;
  for (const [dx, dz, w] of [
    [0, 0, (1 - tx) * (1 - tz)],
    [1, 0, tx * (1 - tz)],
    [0, 1, (1 - tx) * tz],
    [1, 1, tx * tz],
  ] as const) {
    const cx = x0 + dx;
    const cz = z0 + dz;
    if (w <= 0 || cx < 0 || cz < 0 || cx >= field.width || cz >= field.height) continue;
    const i = cz * field.width + cx;
    if (field.body[i] === -1) continue;
    sx += (field.x[i] ?? 0) * w;
    sz += (field.z[i] ?? 0) * w;
    sw += w;
  }
  return sw > 0 ? { x: sx / sw, z: sz / sw } : flowAt(field, x, z);
}

export const isFlowing = (field: FlowField, i: number): boolean => Math.hypot(field.x[i] ?? 0, field.z[i] ?? 0) > 1e-6;
