export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

export interface RegionRule {
  region: string;
  colors: readonly string[];
  min?: Vec3;
  max?: Vec3;
}

export interface RegionSpec {
  size: number;
  tolerance: number;
  regions: readonly string[];
  rules: readonly RegionRule[];
}

export interface Triangle {
  uv: readonly [Vec2, Vec2, Vec2];
  pos: readonly [Vec3, Vec3, Vec3];
}

export const REGION_STEP = 16;
export const KEEP = 0;
export const KEEP_REGION = 'keep';

export const hexColor = (hex: string): Vec3 => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

const inside = (at: Vec3, min: Vec3 = [-Infinity, -Infinity, -Infinity], max: Vec3 = [Infinity, Infinity, Infinity]): boolean =>
  at.every((v, i) => v >= (min[i] ?? -Infinity) && v <= (max[i] ?? Infinity));

export type RegionMatcher = (color: Vec3, at: Vec3) => number;

export function regionMatcher(spec: RegionSpec): RegionMatcher {
  if (spec.regions.length >= 256 / REGION_STEP) throw new Error(`bagian terlalu banyak: ${spec.regions.length}`);
  const rules = spec.rules.map((rule) => {
    const index = rule.region === KEEP_REGION ? -1 : spec.regions.indexOf(rule.region);
    if (index < 0 && rule.region !== KEEP_REGION) throw new Error(`bagian tidak dikenal: ${rule.region}`);
    return { ...rule, id: index + 1, rgb: rule.colors.map(hexColor) };
  });
  const limit = spec.tolerance * spec.tolerance;
  return (color, at) => {
    let best = KEEP;
    let distance = limit;
    for (const rule of rules) {
      if (!inside(at, rule.min, rule.max)) continue;
      for (const [r, g, b] of rule.rgb) {
        const d = (r - color[0]) ** 2 + (g - color[1]) ** 2 + (b - color[2]) ** 2;
        if (d < distance) {
          distance = d;
          best = rule.id;
        }
      }
    }
    return best;
  };
}

export function rasterize(
  triangles: Iterable<Triangle>,
  size: number,
  sample: (x: number, y: number) => Vec3,
  match: RegionMatcher,
): Uint8Array {
  const ids = new Uint8Array(size * size).fill(255);
  for (const { uv, pos } of triangles) {
    const [a, b, c] = uv.map(([u, v]) => [u * size - 0.5, v * size - 0.5] as const) as [Vec2, Vec2, Vec2];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-12) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const x1 = Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const y1 = Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area;
        const w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
        const w0 = 1 - w1 - w2;
        if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
        const at: Vec3 = [
          w0 * pos[0][0] + w1 * pos[1][0] + w2 * pos[2][0],
          w0 * pos[0][1] + w1 * pos[1][1] + w2 * pos[2][1],
          w0 * pos[0][2] + w1 * pos[1][2] + w2 * pos[2][2],
        ];
        ids[y * size + x] = match(sample(x, y), at);
      }
  }
  return ids;
}

export function dilate(ids: Uint8Array, size: number, steps: number): Uint8Array {
  let current = ids;
  for (let step = 0; step < steps; step++) {
    const next = current.slice();
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        if (current[y * size + x] !== 255) continue;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const v = current[ny * size + nx] ?? 255;
          if (v !== 255) {
            next[y * size + x] = v;
            break;
          }
        }
      }
    current = next;
  }
  return current.map((v) => (v === 255 ? KEEP : v));
}

const linear = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

export const luma = ([r, g, b]: Vec3): number => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

export function regionLuma(ids: Uint8Array, size: number, sample: (x: number, y: number) => Vec3, regions: number): number[] {
  const sum = new Array<number>(regions + 1).fill(0);
  const count = new Array<number>(regions + 1).fill(0);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const id = ids[y * size + x] ?? KEEP;
      sum[id] = (sum[id] ?? 0) + luma(sample(x, y));
      count[id] = (count[id] ?? 0) + 1;
    }
  return sum.slice(1).map((s, i) => {
    const n = count[i + 1] ?? 0;
    return n > 0 ? Math.round((s / n) * 100000) / 100000 : 0;
  });
}

export const encodeIds = (ids: Uint8Array): Uint8Array => ids.map((v) => v * REGION_STEP);
