import { GROUND, type GroundLayer } from '../../src/config/ground.ts';
import { PAVING } from '../../src/config/world.ts';
import { hexPaver, type PaverCell } from './pavers.ts';
import { clamp01, fbm, hash2, smoothstep, valueNoise, voronoi } from './noise.ts';

export interface Layer {
  albedo: Uint8ClampedArray;
  height: Float32Array;
  rough: Float32Array;
  normalStrength: number;
}

export type Rgb = [number, number, number];

export interface Sample {
  color: Rgb;
  height: number;
  rough: number;
}

export type Painter = (u: number, v: number) => Sample;

export function hex(color: string): Rgb {
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = clamp01(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};

export const shade = (c: Rgb, f: number): Rgb => [c[0] * f, c[1] * f, c[2] * f];

export function stretched(u: number, v: number, px: number, py: number, seed: number): number {
  const x = u * px;
  const y = v * py;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const w = (n: number, p: number) => ((n % p) + p) % p;
  const c = (i: number, j: number) => hash2(w(x0 + i, px), w(y0 + j, py), seed);
  const top = c(0, 0) + (c(1, 0) - c(0, 0)) * sx;
  const bottom = c(0, 1) + (c(1, 1) - c(0, 1)) * sx;
  return top + (bottom - top) * sy;
}

export const grass = (seed: number): Painter => {
  const deep = hex('#4f9443');
  const mid = hex('#6db456');
  const light = hex('#93cf6c');
  return (u, v) => {
    const warp = fbm(u, v, 2, 3, seed + 41) * 0.35;
    const patch = fbm(u + warp, v - warp, 3, 5, seed);
    const clump = fbm(u - warp, v + warp, 9, 3, seed + 7);
    const blade = stretched(u, v, 224, 112, seed + 3) * 0.55 + stretched(u, v, 384, 192, seed + 5) * 0.45;
    let color = mix(deep, mid, 0.4 + 0.6 * smoothstep(0.25, 0.75, patch));
    color = mix(color, light, smoothstep(0.6, 0.85, clump) * 0.5);
    color = shade(color, 0.93 + blade * 0.14);
    return { color, height: blade * 0.65 + clump * 0.35, rough: 0.92 };
  };
};

const flowers = (seed: number): Painter => {
  const base = grass(seed);
  const petals = [hex('#f2a7bd'), hex('#fff6e3'), hex('#f6d35b'), hex('#c9a4ee')];
  const heart = hex('#f2c94c');
  return (u, v) => {
    const s = base(u, v);
    const cell = voronoi(u, v, 14, seed + 11, 0.7);
    if (hash2(cell.id, 0, seed) > 0.42 || cell.distance > 0.16) return s;
    const petal = petals[Math.floor(hash2(cell.id, 1, seed) * petals.length)] ?? petals[0] ?? heart;
    const center = cell.distance < 0.06;
    const t = smoothstep(0.16, 0.1, cell.distance);
    return {
      color: mix(s.color, center ? heart : petal, t),
      height: s.height + t * 0.5,
      rough: 0.8,
    };
  };
};

const pebbles = (seed: number, cells: number, size: number, density: number, dark: Rgb, light: Rgb) => (u: number, v: number) => {
  const cell = voronoi(u, v, cells, seed, 0.9);
  if (hash2(cell.id, 2, seed) > density || cell.distance > size) return null;
  const dome = Math.sqrt(clamp01(1 - cell.distance / size));
  return { color: mix(dark, light, hash2(cell.id, 3, seed)), dome };
};

export const earth = (
  seed: number,
  a: string,
  b: string,
  stones: [string, string],
  rough: number,
  cracks: boolean,
  density = 0.45,
): Painter => {
  const ca = hex(a);
  const cb = hex(b);
  const stone = pebbles(seed + 9, 24, 0.3, density, hex(stones[0]), hex(stones[1]));
  return (u, v) => {
    const n = fbm(u, v, 4, 5, seed);
    const grain = fbm(u, v, 32, 2, seed + 4);
    let color = shade(mix(ca, cb, smoothstep(0.3, 0.7, n)), 0.92 + grain * 0.16);
    let height = n * 0.4 + grain * 0.2;
    if (cracks) {
      const crack = voronoi(u, v, 6, seed + 21, 1);
      const line = smoothstep(0.025, 0.0, crack.edge) * smoothstep(0.55, 0.75, fbm(u, v, 5, 2, seed + 31));
      color = shade(color, 1 - line * 0.12);
      height -= line * 0.25;
    }
    const p = stone(u, v);
    if (p) {
      color = mix(color, p.color, smoothstep(0, 0.35, p.dome) * 0.85);
      height += p.dome * 0.5;
    }
    return { color, height, rough };
  };
};

const tilled = (seed: number): Painter => {
  const low = hex('#5c3620');
  const high = hex('#8a5733');
  return (u, v) => {
    const wobble = fbm(u, v, 3, 3, seed) * 0.08;
    const ridge = 0.5 + 0.5 * Math.sin((v + wobble) * Math.PI * 2 * 8);
    const clod = fbm(u, v, 24, 3, seed + 5);
    const color = shade(mix(low, high, ridge * 0.75 + clod * 0.25), 0.9 + clod * 0.2);
    return { color, height: ridge * 0.8 + clod * 0.3, rough: 0.97 };
  };
};

const sand = (seed: number): Painter => {
  const a = hex('#e5cf98');
  const b = hex('#f4e6bb');
  return (u, v) => {
    const n = fbm(u, v, 3, 4, seed);
    const ripple = 0.5 + 0.5 * Math.sin((v + fbm(u, v, 2, 3, seed + 3) * 0.25) * Math.PI * 2 * 7);
    const speck = hash2(Math.floor(u * 512), Math.floor(v * 512), seed);
    let color = mix(a, b, n * 0.7 + ripple * 0.3);
    if (speck > 0.985) color = shade(color, 0.82);
    return { color, height: ripple * 0.35 + n * 0.25, rough: 0.86 };
  };
};

const seabed = (seed: number): Painter => {
  const a = hex('#b09c70');
  const b = hex('#c8b688');
  const patch = hex('#97895f');
  const stone = pebbles(seed + 2, 40, 0.16, 0.05, hex('#8a8070'), hex('#cfc4ad'));
  return (u, v) => {
    const n = fbm(u, v, 3, 4, seed);
    const blot = smoothstep(0.55, 0.75, fbm(u, v, 2, 3, seed + 7));
    const ripple = 0.5 + 0.5 * Math.sin((v + fbm(u, v, 2, 3, seed + 3) * 0.3) * Math.PI * 2 * 6);
    const grain = fbm(u, v, 40, 2, seed + 5);
    let color = shade(mix(a, b, n * 0.6 + ripple * 0.4), 0.94 + grain * 0.12);
    color = mix(color, patch, blot * 0.35);
    let height = ripple * 0.3 + n * 0.2 + grain * 0.08;
    const p = stone(u, v);
    if (p) {
      color = mix(color, p.color, smoothstep(0, 0.4, p.dome) * 0.7);
      height += p.dome * 0.25;
    }
    return { color, height, rough: 0.7 };
  };
};

export const cobbles = (seed: number): Painter => {
  const tones = [hex('#a29e9a'), hex('#958f8a'), hex('#aba69f'), hex('#8f8a8f')];
  const mortar = hex('#6d6862');
  return (u, v) => {
    const cell = voronoi(u, v, 6, seed, 0.75);
    const tone = tones[Math.floor(hash2(cell.id, 4, seed) * tones.length)] ?? mortar;
    const face = smoothstep(0.02, 0.12, cell.edge);
    const grain = fbm(u, v, 24, 3, seed + 8);
    const color = mix(mortar, shade(tone, 0.9 + grain * 0.2), face);
    return { color, height: face * (0.75 + grain * 0.25), rough: 0.72 + (1 - face) * 0.2 };
  };
};

export const cliff = (seed: number): Painter => {
  const bands = [hex('#8b8173'), hex('#9e9483'), hex('#7b7366'), hex('#a89d8b')];
  return (u, v) => {
    const warp = fbm(u, v, 3, 4, seed) * 0.35;
    const layer = (v + warp) * bands.length * 2;
    const band = bands[Math.floor(((layer % bands.length) + bands.length) % bands.length)] ?? bands[0] ?? hex('#8b8173');
    const crack = voronoi(u, v, 5, seed + 13, 1);
    const line = smoothstep(0.05, 0, crack.edge);
    const grain = fbm(u, v, 20, 3, seed + 6);
    const color = shade(band, (0.88 + grain * 0.22) * (1 - line * 0.35));
    const ledge = 1 - Math.abs((layer % 1) - 0.5) * 2;
    return { color, height: ledge * 0.5 + grain * 0.3 - line * 0.5, rough: 0.85 };
  };
};

export const asphalt = (seed: number): Painter => {
  const base = hex('#545351');
  return (u, v) => {
    const n = fbm(u, v, 6, 4, seed);
    const speck = hash2(Math.floor(u * 512), Math.floor(v * 512), seed);
    let color = shade(base, 0.9 + n * 0.2);
    if (speck > 0.93) color = shade(color, speck > 0.975 ? 1.35 : 0.75);
    return { color, height: n * 0.3 + (speck > 0.93 ? 0.3 : 0), rough: 0.82 };
  };
};

export const blocks = (
  cols: number,
  rows: number,
  offset: boolean,
  gap: number,
  seed: number,
  tones: Rgb[],
  grout: Rgb,
  rough: number,
  bevel: number,
): Painter => {
  return (u, v) => {
    const row = Math.floor(v * rows);
    const shift = offset && row % 2 === 1 ? 0.5 : 0;
    const x = u * cols + shift;
    const col = Math.floor(x);
    const fx = x - col;
    const fy = v * rows - row;
    const inside = smoothstep(gap, gap + bevel, Math.min(fx, 1 - fx, fy, 1 - fy));
    const id = (((col % cols) + cols) % cols) + row * cols;
    const tone = tones[Math.floor(hash2(id, 5, seed) * tones.length)] ?? grout;
    const grain = fbm(u, v, 16, 3, seed + 3);
    const color = mix(grout, shade(tone, 0.94 + grain * 0.12), inside);
    return { color, height: inside * 0.8 + grain * 0.1, rough: rough + (1 - inside) * 0.25 };
  };
};

export type PaverPattern = (u: number, v: number, meters: number) => PaverCell;

export const pavers = (seed: number, meters: number, pattern: PaverPattern): Painter => {
  const joint = PAVING.joint / PAVING.across;
  const bevel = PAVING.bevel / PAVING.across;
  const n = Math.round(meters);
  const tones = [hex('#b3b0aa'), hex('#a9a59e'), hex('#bcb9b2'), hex('#a09c95'), hex('#b1aca3'), hex('#aeaca8')];
  const dust = hex('#d2cfc8');
  const sand = hex('#6f6656');
  const moss = hex('#5f6447');
  const grime = hex('#6f6a62');
  return (u, v) => {
    const cell = pattern(u, v, meters);
    const r1 = hash2(cell.id, 1, seed);
    const r2 = hash2(cell.id, 2, seed);
    const r3 = hash2(cell.id, 3, seed);
    const r4 = hash2(cell.id, 4, seed);
    const tone = tones[Math.floor(r1 * tones.length)] ?? sand;
    const stain = fbm(u, v, 2 * n, 4, seed + 9);
    const grain = fbm(u, v, 48 * n, 2, seed + 3);
    const fleck = valueNoise(u * 160 * n, v * 160 * n, 160 * n, seed + 5);
    const pebble = voronoi(u, v, 70 * n, seed + 7, 0.9);
    const t = clamp01((cell.edge - joint) / bevel);
    const round = Math.sqrt(1 - (1 - t) * (1 - t));
    const tilt = (cell.dx * (r2 - 0.5) + cell.dy * (r3 - 0.5)) * 0.16;
    if (cell.edge < joint) {
      const fill = fbm(u, v, 40 * n, 3, seed + 11);
      const green = smoothstep(0.55, 0.8, fbm(u, v, 6 * n, 3, seed + 13));
      const color = shade(mix(mix(sand, grime, fill * 0.6), moss, green * 0.75), 0.6 + fill * 0.2);
      return { color, height: 0.05 + fill * 0.04, rough: 0.97 };
    }
    let color = shade(tone, 0.9 + (r4 - 0.5) * 0.2 + grain * 0.1 + (fleck - 0.5) * 0.08);
    if (pebble.distance < 0.18 && hash2(pebble.id, 9, seed) > 0.6) color = shade(color, 0.86 + hash2(pebble.id, 10, seed) * 0.3);
    color = mix(color, grime, smoothstep(0.55, 0.85, stain) * 0.3);
    color = mix(color, dust, smoothstep(0.45, 0.8, fbm(u, v, 12 * n, 4, seed + 17)) * 0.35 * (1 - round * 0.4));
    color = shade(color, 0.7 + 0.3 * round);
    const height = 0.55 + round * 0.35 + (r4 - 0.5) * 0.06 + tilt + stain * 0.03;
    return { color, height, rough: 0.86 + (1 - round) * 0.08 - smoothstep(0.6, 0.9, stain) * 0.08 };
  };
};

export const planks = (seed: number): Painter => {
  const tones = [hex('#b07a46'), hex('#a46f3e'), hex('#ba8650'), hex('#9f6a3b')];
  const seam = hex('#5e3a20');
  const rows = 6;
  return (u, v) => {
    const row = Math.floor(v * rows);
    const joint = hash2(row, 6, seed);
    const fx = (((u + joint) % 1) + 1) % 1;
    const fy = v * rows - row;
    const tone = tones[Math.floor(hash2(row, 7, seed) * tones.length)] ?? seam;
    const grain = stretched(u, v, 6, 96, seed + row) * 0.7 + stretched(u, v, 12, 192, seed + 2) * 0.3;
    const knot = voronoi(u, v, 5, seed + 30).distance;
    const ring = knot < 0.12 ? 0.5 + 0.5 * Math.sin(knot * 90) : 0.5;
    const inside = smoothstep(0, 0.06, Math.min(fy, 1 - fy)) * smoothstep(0, 0.006, Math.min(fx, 1 - fx));
    const color = mix(seam, shade(tone, 0.82 + grain * 0.3 + (ring - 0.5) * 0.15), inside);
    return { color, height: inside * 0.7 + grain * 0.2, rough: 0.5 + (1 - inside) * 0.3 };
  };
};

const carpet = (seed: number): Painter => {
  const a = hex('#87323e');
  const b = hex('#a2475a');
  return (u, v) => {
    const weave = (Math.sin(u * Math.PI * 2 * 128) * Math.sin(v * Math.PI * 2 * 128) + 1) / 2;
    const n = fbm(u, v, 8, 3, seed);
    const color = shade(mix(a, b, n), 0.9 + weave * 0.15);
    return { color, height: weave * 0.4 + n * 0.2, rough: 0.96 };
  };
};

export interface PainterSpec {
  paint: Painter;
  normal: number;
}

export const GROUND_PAINTERS: Record<GroundLayer, PainterSpec> = {
  grass: { paint: grass(11), normal: 2.2 },
  grass_flowers: { paint: flowers(12), normal: 2.2 },
  dirt: { paint: earth(13, '#8a5a36', '#a06c43', ['#6e4529', '#c09670'], 0.95, false), normal: 2.6 },
  path: { paint: earth(14, '#d1b07f', '#e3c99d', ['#b59a74', '#ead6b1'], 0.9, true, 0.18), normal: 1.8 },
  tilled: { paint: tilled(15), normal: 3.2 },
  sand: { paint: sand(16), normal: 1.6 },
  water: { paint: seabed(17), normal: 1.4 },
  stone: { paint: cobbles(18), normal: 3.4 },
  wood_floor: { paint: planks(19), normal: 2 },
  cliff: { paint: cliff(20), normal: 3.6 },
  asphalt: { paint: asphalt(21), normal: 1.4 },
  paving: { paint: pavers(22, GROUND.worldScale, hexPaver), normal: 5.5 },
  ceramic: {
    paint: blocks(4, 4, false, 0.012, 23, [hex('#ece8e0'), hex('#f2efe8'), hex('#e6e1d7')], hex('#cbc4b7'), 0.22, 0.02),
    normal: 1.6,
  },
  carpet: { paint: carpet(24), normal: 1.2 },
};

export function paintLayer(layer: GroundLayer, size: number): Layer {
  return paintWith(GROUND_PAINTERS[layer], size);
}

export function paintWith({ paint, normal }: PainterSpec, size: number): Layer {
  const albedo = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const s = paint((x + 0.5) / size, (y + 0.5) / size);
      const i = y * size + x;
      albedo[i * 4] = s.color[0];
      albedo[i * 4 + 1] = s.color[1];
      albedo[i * 4 + 2] = s.color[2];
      albedo[i * 4 + 3] = 255;
      height[i] = s.height;
      rough[i] = clamp01(s.rough);
    }
  return { albedo, height, rough, normalStrength: normal };
}

export function normalFromHeight(height: Float32Array, size: number, strength: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const at = (x: number, y: number) => height[(((y % size) + size) % size) * size + (((x % size) + size) % size)] ?? 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx =
        (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) * strength;
      const dy =
        (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * strength;
      const nx = -dx;
      const ny = dy;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      out[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  return out;
}

export function grayscale(values: Float32Array): Uint8ClampedArray {
  const out = new Uint8ClampedArray(values.length * 4);
  values.forEach((value, i) => {
    const g = Math.round(clamp01(value) * 255);
    out[i * 4] = g;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = g;
    out[i * 4 + 3] = 255;
  });
  return out;
}
