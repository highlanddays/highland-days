import { SWASH, WATER } from '../../config/world';
import type { Heightfield } from '../map/height';

export interface ShoreField {
  x0: number;
  z0: number;
  cols: number;
  rows: number;
  cell: number;
  max: number;
  data: Uint8Array;
}

export interface SwashState {
  level: number;
  rising: boolean;
  wet: number;
  film: number;
  foam: number;
}

export type SwashTuning = typeof SWASH;

const fract = (v: number): number => v - Math.floor(v);
export function hash1(n: number): number {
  let p = fract(n * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

export function hash2(x: number, y: number): number {
  let a = fract(x * 0.1031);
  let b = fract(y * 0.1031);
  let c = fract(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}
const smooth = (t: number): number => t * t * (3 - 2 * t);
const smoothstep = (a: number, b: number, v: number): number => smooth(Math.min(1, Math.max(0, (v - a) / (b - a))));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = smooth(x - ix);
  const v = smooth(y - iy);
  return mix(mix(hash2(ix, iy), hash2(ix + 1, iy), u), mix(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), u), v);
}

export const swashClock = (nowMs: number, wrap: number = SWASH.wrap): number => (((nowMs / 1000) % wrap) + wrap) % wrap;

export function waveOf(n: number, along: number, s: SwashTuning = SWASH) {
  const start = n * s.period + hash1(n) * s.jitter * s.period;
  const length = s.period * (1 - s.jitter * 0.5) * mix(0.85, 1.1, hash1(n + 7.31));
  const big = hash1(n * 1.7 + 5.2) > 1 - s.big.chance ? s.big.boost : 1;
  const reach = mix(s.reach[0], s.reach[1], hash1(n + 17.3) * 0.65 + along * 0.35) * big;
  return { start, length, reach, peak: start + length * s.rise };
}

const profileOf = (u: number, rise: number): number =>
  u < 0 || u > 1 ? 0 : u < rise ? 1 - (1 - u / rise) ** 2 : 1 - smoothstep(rise, 1, u);

export function swashAt(time: number, x: number, z: number, distance: number, s: SwashTuning = SWASH): SwashState {
  const along = valueNoise(x / s.spread, z / s.spread);
  const t = time - along * s.lag;
  const n = Math.floor(t / s.period);
  let level = 0;
  let foam = 0;
  let rising = false;
  let wet = 0;
  for (const k of [n, n - 1, n - 2]) {
    const w = waveOf(k, along, s);
    const u = (t - w.start) / w.length;
    const profile = profileOf(u, s.rise);
    const ripple = (valueNoise(x / 1.3 + k * 3.1, z / 1.3) - 0.5) * s.wobble;
    const reach = Math.max(0, w.reach + ripple);
    const here = reach * profile;
    if (profile > 0 && here > level) {
      level = here;
      rising = u < s.rise;
      const front = Math.exp(-(((distance - here) / s.foam.width) ** 2));
      foam = front * s.foam.amount * (u < s.rise ? 1 : 1 - smoothstep(s.rise, 0.75, u) * (1 - s.foam.trail));
    }
    if (t >= w.peak) wet = Math.max(wet, Math.exp(-(t - w.peak) / s.wet.dry) * (1 - smoothstep(reach - s.edge, reach, distance)));
  }
  const film = level > 0 ? 1 - smoothstep(level - s.edge, level, distance) : 0;
  return { level, rising, wet: Math.max(wet, film), film, foam: level > 0 ? foam : 0 };
}

export function shoreField(
  hf: Heightfield,
  isSea: (x: number, z: number) => boolean,
  surface: number = WATER.surface,
  max: number = SWASH.field.max,
): ShoreField | null {
  const stride = hf.cols + 1;
  const wet = new Uint8Array((hf.rows + 1) * stride);
  let lo: [number, number] = [Infinity, Infinity];
  let hi: [number, number] = [-Infinity, -Infinity];
  for (let j = 0; j <= hf.rows; j++)
    for (let i = 0; i <= hf.cols; i++)
      if ((hf.data[j * stride + i] ?? 0) < surface && isSea(i * hf.cell, j * hf.cell)) {
        wet[j * stride + i] = 1;
        lo = [Math.min(lo[0], i), Math.min(lo[1], j)];
        hi = [Math.max(hi[0], i), Math.max(hi[1], j)];
      }
  if (!Number.isFinite(lo[0])) return null;
  const pad = Math.ceil(max / hf.cell) + 1;
  const i0 = Math.max(0, lo[0] - pad);
  const j0 = Math.max(0, lo[1] - pad);
  const cols = Math.min(hf.cols, hi[0] + pad) - i0 + 1;
  const rows = Math.min(hf.rows, hi[1] + pad) - j0 + 1;
  const height = (i: number, j: number) => hf.data[(j + j0) * stride + i + i0] ?? 0;
  const seed = (i: number, j: number) => wet[(j + j0) * stride + i + i0] === 1;
  const dist = new Float32Array(cols * rows).fill(max);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      if (seed(i, j)) {
        dist[k] = 0;
        continue;
      }
      const h = height(i, j);
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows || !seed(ni, nj)) continue;
        const low = height(ni, nj);
        const cross = h > low ? ((h - surface) / (h - low)) * hf.cell : hf.cell / 2;
        dist[k] = Math.min(dist[k] ?? max, Math.max(0, cross));
      }
    }
  const diag = hf.cell * Math.SQRT2;
  const relax = (k: number, n: number, step: number) => {
    const v = (dist[n] ?? max) + step;
    if (v < (dist[k] ?? max)) dist[k] = v;
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      if (i > 0) relax(k, k - 1, hf.cell);
      if (j > 0) relax(k, k - cols, hf.cell);
      if (i > 0 && j > 0) relax(k, k - cols - 1, diag);
      if (i < cols - 1 && j > 0) relax(k, k - cols + 1, diag);
    }
  for (let j = rows - 1; j >= 0; j--)
    for (let i = cols - 1; i >= 0; i--) {
      const k = j * cols + i;
      if (i < cols - 1) relax(k, k + 1, hf.cell);
      if (j < rows - 1) relax(k, k + cols, hf.cell);
      if (i < cols - 1 && j < rows - 1) relax(k, k + cols + 1, diag);
      if (i > 0 && j < rows - 1) relax(k, k + cols - 1, diag);
    }
  const data = new Uint8Array(cols * rows);
  dist.forEach((d, k) => {
    data[k] = Math.round((Math.min(max, d) / max) * 255);
  });
  return { x0: i0 * hf.cell, z0: j0 * hf.cell, cols, rows, cell: hf.cell, max, data };
}

export function fieldDistance(field: ShoreField, x: number, z: number): number {
  const fx = Math.min(field.cols - 1, Math.max(0, (x - field.x0) / field.cell));
  const fz = Math.min(field.rows - 1, Math.max(0, (z - field.z0) / field.cell));
  const i = Math.max(0, Math.min(field.cols - 2, Math.floor(fx)));
  const j = Math.max(0, Math.min(field.rows - 2, Math.floor(fz)));
  const u = fx - i;
  const v = fz - j;
  const g = (a: number, b: number) => ((field.data[b * field.cols + a] ?? 255) / 255) * field.max;
  return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v);
}
