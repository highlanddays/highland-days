import { WORLD_VECTOR } from '../../src/config/world.ts';
import { hillLift, localAreas, plateauLevel, prepare } from '../../src/world/vector/bake.ts';
import { riverPath, type RiverPath } from '../../src/world/vector/river.ts';
import type { Point, VectorBuilder } from './lib.ts';
import { random } from './scatter.ts';

export type Course = [x: number, z: number, width: number, depth: number][];
export type Leveled = [x: number, z: number, width: number, depth: number, level: number][];
export type Ground = (x: number, z: number) => number;
type Dir = 'n' | 's' | 'e' | 'w';

export interface Drop {
  x: number;
  z: number;
  dir: Dir;
  top: number;
  bottom: number;
}
export interface Stream {
  points: Leveled;
  levels: number[];
  drops: Drop[];
}
export interface Rules {
  calm?: readonly [number, number];
  start?: number;
  end?: number;
  seed?: number;
}

const AXIS: Record<Dir, Point> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const RULES = { calm: [6.5, 10], spacing: 3 } as const;

export function groundOf(m: VectorBuilder): Ground {
  const area = prepare(m.toJSON());
  const near = localAreas(area);
  return (x, z) => {
    const local = near(x, z);
    return plateauLevel(local, x, z) + hillLift(local, x, z);
  };
}

const at = (list: readonly number[], k: number) => list[Math.max(0, Math.min(list.length - 1, k))] ?? 0;

const tangent = (p: RiverPath, k: number, reach = 2): Point => {
  const dx = at(p.x, k + reach) - at(p.x, k - reach);
  const dz = at(p.z, k + reach) - at(p.z, k - reach);
  const len = Math.hypot(dx, dz) || 1;
  return [dx / len, dz / len];
};

const lengths = (p: RiverPath): number[] => {
  const s = [0];
  for (let k = 1; k < p.x.length; k++) s.push(at(s, k - 1) + Math.hypot(at(p.x, k) - at(p.x, k - 1), at(p.z, k) - at(p.z, k - 1)));
  return s;
};

const noise = (seed: number, k: number) => {
  const h = Math.imul((seed * 374761393 + k * 668265263) | 0, 1274126177);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

export function planStream(course: Course, ground: Ground, rules: Rules = {}): Stream {
  const { margin } = WORLD_VECTOR.river;
  const [calmest, longest] = rules.calm ?? RULES.calm;
  const rough = riverPath({ kind: 'river', points: course });
  const s = lengths(rough);
  const total = s.at(-1) ?? 0;
  const low = rough.x.map((x, k) => {
    const [tx, tz] = tangent(rough, k);
    const half = at(rough.half, k) + margin;
    return Math.min(...[-half, 0, half].map((o) => ground(x - tz * o, at(rough.z, k) + tx * o)));
  });
  const floor = rules.end ?? -Infinity;
  const levelFrom = (k: number, n: number): number => {
    const until = at(s, k) + calmest + (longest - calmest) * noise(rules.seed ?? 1, n);
    let least = Infinity;
    for (let j = k; j < s.length && at(s, j) <= until; j++) least = Math.min(least, at(low, j));
    return Math.max(floor, Math.floor(least + 0.05));
  };
  const levels = [Math.min(rules.start ?? Infinity, levelFrom(0, 0))];
  const cuts: number[] = [];
  let from = 0;
  for (let k = 1; k < s.length; k++) {
    const now = levels.at(-1) ?? 0;
    if (at(low, k) >= now || now <= floor || at(s, k) - from < calmest || total - at(s, k) < calmest / 2) continue;
    const next = levelFrom(k, levels.length);
    if (next >= now) continue;
    cuts.push(k);
    levels.push(next);
    from = at(s, k);
  }

  const drops = cuts.map((k, n): Drop => {
    const [tx, tz] = tangent(rough, k, 6);
    const flat = Math.abs(tx) > Math.abs(tz);
    const dir: Dir = flat ? (tx > 0 ? 'e' : 'w') : tz > 0 ? 's' : 'n';
    const x = at(rough.x, k);
    const z = at(rough.z, k);
    return { x: flat ? Math.round(x) : x, z: flat ? z : Math.round(z), dir, top: levels[n] ?? 0, bottom: levels[n + 1] ?? 0 };
  });

  const points: Leveled = [];
  let level = levels[0] ?? 0;
  const put = (x: number, z: number, k: number) => points.push([x, z, at(rough.half, k) * 2, at(rough.depth, k), level]);
  let last = -Infinity;
  for (let k = 0; k < s.length; k++) {
    const n = cuts.indexOf(k);
    const drop = drops[n];
    if (drop) {
      const [ax, az] = AXIS[drop.dir];
      const straight = at(rough.half, k) + 0.8;
      for (const o of [-straight, 0, straight]) {
        if (o === 0) level = drop.bottom;
        put(drop.x + ax * o, drop.z + az * o, k);
      }
      last = at(s, k) + straight;
      continue;
    }
    const clear = cuts.every((c) => Math.abs(at(s, c) - at(s, k)) > at(rough.half, c) + 0.8 + RULES.spacing * 0.6);
    const ends = k === 0 || k === s.length - 1;
    if (ends || (clear && at(s, k) - last >= RULES.spacing && total - at(s, k) > RULES.spacing * 0.6)) {
      put(at(rough.x, k), at(rough.z, k), k);
      last = at(s, k);
    }
  }

  return { points, levels, drops };
}

export function drawStream(m: VectorBuilder, stream: Stream, shore = 'grass', shoreWidth = 0.3, valley?: number): Stream {
  m.shape({ kind: 'river', points: stream.points, shore, shoreWidth, ...(valley ? { valley } : {}) });
  return stream;
}

export function dressStream(m: VectorBuilder, stream: Stream, seed: number): void {
  const rand = random(seed);
  const { points, drops } = stream;
  for (const d of drops) {
    const [ax, az] = AXIS[d.dir];
    const wide = points.reduce((best, p) => (Math.hypot(p[0] - d.x, p[1] - d.z) < Math.hypot(best[0] - d.x, best[1] - d.z) ? p : best))[2];
    for (const side of [-1, 1]) {
      const out = (wide / 2 + 0.55 + rand() * 0.2) * side;
      const back = 0.5 - rand() * 0.6;
      m.rock(d.x - ax * back - az * out, d.z - az * back + ax * out, 0.75 + rand() * 0.35, Math.floor(rand() * 6));
      if (rand() < 0.6) {
        const far = (wide / 2 + 1.7 + rand()) * side;
        const down = 1 + rand() * 1.5;
        m.prop('bush', d.x + ax * down - az * far, d.z + az * down + ax * far, { flowers: false, scale: 0.7 + rand() * 0.3 });
      }
    }
  }
  for (let i = 1; i < points.length - 1; i++) {
    const [x, z, wide] = points[i] ?? [0, 0, 0];
    const [nx, nz] = points[i + 1] ?? [x, z];
    if (drops.some((d) => Math.hypot(d.x - x, d.z - z) < 2.6) || rand() > 0.5) continue;
    const len = Math.hypot(nx - x, nz - z) || 1;
    const out = (wide / 2 + 0.35 + rand() * 0.3) * (rand() < 0.5 ? -1 : 1);
    m.rock(x - ((nz - z) / len) * out, z + ((nx - x) / len) * out, 0.45 + rand() * 0.35, Math.floor(rand() * 6));
  }
}
