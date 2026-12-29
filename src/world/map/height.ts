import { cellOf, type Cells } from './pages';

export interface Heightfield {
  cols: number;
  rows: number;
  cell: number;
  data: Cells<Float32Array>;
}

export interface FlatField extends Heightfield {
  data: Float32Array;
}

export interface Relief {
  large: { amp: number; size: number };
  small: { amp: number; size: number };
  falloff: number;
}

export interface HeightInput {
  width: number;
  height: number;
  cell: number;
  level: (tx: number, ty: number) => number;
  lift: (x: number, z: number) => number;
  override: (x: number, z: number) => number | null;
  flat: Uint8Array;
  relief: Relief | null;
  seed: number;
}

const hash = (x: number, z: number, seed: number): number => {
  let h = (x * 374761393 + z * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1;
};

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export function valueNoise(x: number, z: number, seed: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const u = fade(x - x0);
  const v = fade(z - z0);
  const a = hash(x0, z0, seed);
  const b = hash(x0 + 1, z0, seed);
  const c = hash(x0, z0 + 1, seed);
  const d = hash(x0 + 1, z0 + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export const undulation = (x: number, z: number, seed: number, relief: Relief): number =>
  valueNoise(x / relief.large.size, z / relief.large.size, seed) * relief.large.amp +
  valueNoise(x / relief.small.size, z / relief.small.size, seed + 7) * relief.small.amp;

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function touching(width: number, height: number, x: number, z: number): [number, number][] {
  const xs = Number.isInteger(x) ? [x - 1, x] : [Math.floor(x)];
  const zs = Number.isInteger(z) ? [z - 1, z] : [Math.floor(z)];
  const out: [number, number][] = [];
  for (const tz of zs) for (const tx of xs) if (tx >= 0 && tz >= 0 && tx < width && tz < height) out.push([tx, tz]);
  return out;
}

export function bakeHeights(input: HeightInput): FlatField {
  const { width, height, cell } = input;
  const cols = Math.round(width / cell);
  const rows = Math.round(height / cell);
  const stride = cols + 1;
  const data = new Float32Array(stride * (rows + 1));
  const distance = new Float32Array(data.length).fill(Infinity);
  const queue: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const x = i * cell;
      const z = j * cell;
      const tiles = touching(width, height, x, z);
      const base = input.override(x, z) ?? Math.max(...tiles.map(([tx, tz]) => input.level(tx, tz)));
      data[j * stride + i] = base + input.lift(x, z);
      const border = i === 0 || j === 0 || i === cols || j === rows;
      if (border || tiles.some(([tx, tz]) => input.flat[tz * width + tx] === 1)) {
        distance[j * stride + i] = 0;
        queue.push(j * stride + i);
      }
    }
  const relief = input.relief;
  if (!relief) return { cols, rows, cell, data };
  for (const at of queue) {
    const i = at % stride;
    const j = (at - i) / stride;
    const d = distance[at] ?? 0;
    if (d >= relief.falloff) continue;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni > cols || nj > rows) continue;
        const n = nj * stride + ni;
        const next = d + cell * Math.hypot(di, dj);
        if (next < (distance[n] ?? 0)) {
          distance[n] = next;
          queue.push(n);
        }
      }
  }
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const k = j * stride + i;
      const w = smoothstep(0, relief.falloff, distance[k] ?? Infinity);
      if (w > 0) data[k] = (data[k] ?? 0) + w * undulation(i * cell, j * cell, input.seed, relief);
    }
  return { cols, rows, cell, data };
}

export function heightAt(hf: Heightfield, x: number, z: number): number {
  const fx = Math.min(hf.cols, Math.max(0, x / hf.cell));
  const fz = Math.min(hf.rows, Math.max(0, z / hf.cell));
  const i = Math.min(hf.cols - 1, Math.floor(fx));
  const j = Math.min(hf.rows - 1, Math.floor(fz));
  const u = fx - i;
  const v = fz - j;
  const stride = hf.cols + 1;
  const a = cellOf(hf.data, stride, 1, i, j);
  const b = cellOf(hf.data, stride, 1, i, j + 1);
  const c = cellOf(hf.data, stride, 1, i + 1, j + 1);
  const d = cellOf(hf.data, stride, 1, i + 1, j);
  return v >= u ? a + (c - b) * u + (b - a) * v : a + (d - a) * u + (c - d) * v;
}

export const sampleAt = (hf: Heightfield, i: number, j: number): number =>
  cellOf(hf.data, hf.cols + 1, 1, Math.min(hf.cols, Math.max(0, i)), Math.min(hf.rows, Math.max(0, j)));

export function normalAt(hf: Heightfield, i: number, j: number): [number, number, number] {
  const dx = (sampleAt(hf, i + 1, j) - sampleAt(hf, i - 1, j)) / (2 * hf.cell);
  const dz = (sampleAt(hf, i, j + 1) - sampleAt(hf, i, j - 1)) / (2 * hf.cell);
  const len = Math.hypot(dx, 1, dz);
  return [-dx / len, 1 / len, -dz / len];
}

export function gradeAlong(hf: Heightfield, x: number, z: number, dx: number, dz: number, step: number): number {
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return 0;
  const ux = (dx / len) * step;
  const uz = (dz / len) * step;
  return (heightAt(hf, x + ux, z + uz) - heightAt(hf, x, z)) / step;
}

export const climbFactor = (grade: number, slow: number): number => 1 / (1 + slow * Math.max(0, grade));
