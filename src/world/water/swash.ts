import { SURF, SWASH, WATER } from '../../config/world';
import { sampleAt, type Heightfield } from '../map/height';
import { CellPages } from '../map/pages';
import { seaAt, type AreaData } from '../map/logic';

export interface ShoreField {
  x0: number;
  z0: number;
  cols: number;
  rows: number;
  cell: number;
  max: number;
  deep: number;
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
export type SurfTuning = typeof SURF;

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
      foam =
        front * s.foam.amount * smoothstep(0, s.foam.grow, here) * (u < s.rise ? 1 : 1 - smoothstep(s.rise, 0.75, u) * (1 - s.foam.trail));
    }
    const keep = 1 - smoothstep(2, 3, t / s.period - k);
    if (t >= w.peak) wet = Math.max(wet, Math.exp(-(t - w.peak) / s.wet.dry) * (1 - smoothstep(reach - s.edge, reach, distance)) * keep);
  }
  const film = level > 0 ? 1 - smoothstep(level - s.edge, level, distance) : 0;
  return { level, rising, wet: Math.max(wet, film), film, foam: level > 0 ? foam : 0 };
}

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function spread(
  cols: number,
  rows: number,
  cell: number,
  limit: number,
  heights: Float32Array,
  surface: number,
  seed: (k: number) => boolean,
) {
  const dist = new Float32Array(cols * rows).fill(limit);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      if (seed(k)) {
        dist[k] = 0;
        continue;
      }
      const h = heights[k] ?? 0;
      for (const [di, dj] of NEIGHBOURS) {
        const ni = i + di;
        const nj = j + dj;
        const n = nj * cols + ni;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows || !seed(n)) continue;
        const other = heights[n] ?? 0;
        const ratio = Math.abs(h - surface) / Math.max(1e-6, Math.abs(h - other));
        dist[k] = Math.min(dist[k] ?? limit, ratio <= 1 ? ratio * cell : cell / 2);
      }
    }
  const diag = cell * Math.SQRT2;
  const relax = (k: number, n: number, step: number) => {
    const v = (dist[n] ?? limit) + step;
    if (v < (dist[k] ?? limit)) dist[k] = v;
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      if (i > 0) relax(k, k - 1, cell);
      if (j > 0) relax(k, k - cols, cell);
      if (i > 0 && j > 0) relax(k, k - cols - 1, diag);
      if (i < cols - 1 && j > 0) relax(k, k - cols + 1, diag);
    }
  for (let j = rows - 1; j >= 0; j--)
    for (let i = cols - 1; i >= 0; i--) {
      const k = j * cols + i;
      if (i < cols - 1) relax(k, k + 1, cell);
      if (j < rows - 1) relax(k, k + cols, cell);
      if (i < cols - 1 && j < rows - 1) relax(k, k + cols + 1, diag);
      if (i > 0 && j < rows - 1) relax(k, k + cols - 1, diag);
    }
  return dist;
}

export const nearSea =
  (area: Pick<AreaData, 'width' | 'height' | 'sea'>, reach: number = SWASH.field.near) =>
  (x: number, z: number): boolean => {
    for (const dz of [-reach, 0, reach]) for (const dx of [-reach, 0, reach]) if (seaAt(area, x + dx, z + dz) > 0) return true;
    return false;
  };

function copied(hf: Heightfield, cols: number, rows: number): Float32Array {
  const h = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) h[j * cols + i] = sampleAt(hf, i, j);
  return h;
}

export function shoreField(
  hf: Heightfield,
  isSea: (x: number, z: number) => boolean,
  surface: number = WATER.surface,
  max: number = SWASH.field.max,
  deep: number = SWASH.field.deep,
): ShoreField | null {
  const cols = hf.cols + 1;
  const rows = hf.rows + 1;
  const wet = new Uint8Array(cols * rows);
  const h = hf.data instanceof CellPages ? copied(hf, cols, rows) : hf.data;
  let any = false;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++)
      if ((h[j * cols + i] ?? 0) < surface && isSea(i * hf.cell, j * hf.cell)) {
        wet[j * cols + i] = 1;
        any = true;
      }
  if (!any) return null;
  const land = spread(cols, rows, hf.cell, max, h, surface, (k) => wet[k] === 1);
  const sea = spread(cols, rows, hf.cell, deep, h, surface, (k) => wet[k] !== 1);
  const data = new Uint8Array(cols * rows);
  for (let k = 0; k < data.length; k++) {
    const d = Math.min(max, Math.max(-deep, (land[k] ?? 0) - (sea[k] ?? 0)));
    data[k] = Math.round(((d + deep) / (max + deep)) * 255);
  }
  return { x0: 0, z0: 0, cols, rows, cell: hf.cell, max, deep, data };
}

export function fieldDistance(field: ShoreField, x: number, z: number): number {
  const fx = Math.min(field.cols - 1, Math.max(0, (x - field.x0) / field.cell));
  const fz = Math.min(field.rows - 1, Math.max(0, (z - field.z0) / field.cell));
  const i = Math.max(0, Math.min(field.cols - 2, Math.floor(fx)));
  const j = Math.max(0, Math.min(field.rows - 2, Math.floor(fz)));
  const u = fx - i;
  const v = fz - j;
  const g = (a: number, b: number) => ((field.data[b * field.cols + a] ?? 255) / 255) * (field.max + field.deep) - field.deep;
  return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v);
}

export interface SurfState {
  height: number;
  foam: number;
  crest: number;
  slope: number;
}

export function surfAmp(sc: number, f: SurfTuning = SURF): number {
  if (sc > f.breakAt)
    return mix(f.height.peak, f.height.far, smoothstep(f.breakAt, f.range, sc)) * (1 - smoothstep(f.range * 0.75, f.range, sc));
  return mix(f.height.bore, f.height.peak, Math.max(0, sc) / f.breakAt);
}

export function surfAt(time: number, x: number, z: number, s: number, w: SwashTuning = SWASH, f: SurfTuning = SURF): SurfState {
  const along = valueNoise(x / w.spread, z / w.spread);
  const t = time - along * w.lag;
  const n = Math.floor(t / w.period);
  const mean = (w.reach[0] + w.reach[1]) / 2;
  const out: SurfState = { height: 0, foam: 0, crest: 0, slope: 0 };
  for (const k of [n - 1, n, n + 1, n + 2]) {
    const wave = waveOf(k, along, w);
    const sc = f.speed * (wave.start - t);
    if (sc > f.range) continue;
    if (sc >= 0) {
      const x = s - sc;
      const a = x < 0 ? f.shape.front : f.shape.back;
      const shape = Math.exp(-(x * x) / (a * a));
      const amp = surfAmp(sc, f) * (wave.reach / mean);
      const h = amp * shape;
      if (h > out.height) {
        out.height = h;
        out.crest = h / f.height.peak;
        out.slope = (h * -2 * x) / (a * a);
      }
      const broken = 1 - smoothstep(f.breakAt * 0.6, f.breakAt * 1.4, sc);
      const band = smoothstep(-0.3, 0, x) * (1 - smoothstep(0, Math.max(0.05, f.foam.trail * broken), x));
      out.foam = Math.max(out.foam, broken * band * f.foam.amount);
    } else {
      const since = -sc / f.speed;
      const band = smoothstep(-0.3, 0, s) * (1 - smoothstep(0, f.foam.trail + since * f.foam.spread, s));
      out.foam = Math.max(out.foam, band * f.foam.amount * Math.exp(-since / f.foam.linger));
    }
  }
  const calm = (1 - smoothstep(f.range * 0.8, f.range, s)) * smoothstep(0, f.settle, s);
  return { ...out, height: out.height * calm, slope: out.slope * calm };
}

export type SurfCueKind = 'crash' | 'hiss';

export interface SurfCue {
  kind: SurfCueKind;
  at: number;
  strength: number;
}

export function surfCues(
  from: number,
  to: number,
  x: number,
  z: number,
  lead: Readonly<Record<SurfCueKind, number>>,
  span = Infinity,
  w: SwashTuning = SWASH,
  f: SurfTuning = SURF,
): SurfCue[] {
  if (!(to > from) || to - from > span) return [];
  const along = valueNoise(x / w.spread, z / w.spread);
  const shift = along * w.lag;
  const mean = (w.reach[0] + w.reach[1]) / 2;
  const first = Math.floor((from - shift) / w.period) - 1;
  const last = Math.floor((to - shift + Math.max(lead.crash, lead.hiss) + f.breakAt / f.speed) / w.period) + 1;
  const cues: SurfCue[] = [];
  for (let k = first; k <= last; k++) {
    const wave = waveOf(k, along, w);
    const strength = wave.reach / mean;
    const times: [SurfCueKind, number][] = [
      ['crash', wave.start - f.breakAt / f.speed + shift - lead.crash],
      ['hiss', wave.peak + shift - lead.hiss],
    ];
    for (const [kind, at] of times) if (at > from && at <= to) cues.push({ kind, at, strength });
  }
  return cues.sort((a, b) => a.at - b.at);
}
