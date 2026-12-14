import type { SurfaceName } from '../../src/config/surfaces.ts';
import type { GroundLayer } from '../../src/config/ground.ts';
import { clamp01, fbm, hash2, smoothstep } from './noise.ts';
import { bambooCulm } from '../models/trees/procedural.ts';
import type { PhotoSpec } from './photo.ts';
import { PAVING } from '../../src/config/world.ts';
import { hexPaver } from './pavers.ts';
import { GROUND_PAINTERS, blocks, pavers, hex, mix, shade, stretched, type Painter, type PainterSpec } from './paint.ts';

const plaster = (seed: number, a: string, b: string): Painter => {
  const ca = hex(a);
  const cb = hex(b);
  return (u, v) => {
    const mottle = fbm(u, v, 4, 5, seed);
    const grain = fbm(u, v, 48, 2, seed + 3);
    const stain = smoothstep(0.62, 0.8, fbm(u, v, 2, 3, seed + 9)) * smoothstep(0.4, 1, v);
    const color = shade(mix(ca, cb, mottle), (0.96 + grain * 0.08) * (1 - stain * 0.08));
    return { color, height: grain * 0.35 + mottle * 0.2, rough: 0.9 };
  };
};

interface Leaf {
  tone: number;
  dome: number;
  along: number;
  rib: number;
  order: number;
}

const wrapCell = (g: number, n: number) => ((g % n) + n) % n;

function leafAt(u: number, v: number, cells: number, seed: number): Leaf | null {
  const x = u * cells;
  const y = v * cells;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let best: Leaf | null = null;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const wx = wrapCell(cx + i, cells);
      const wy = wrapCell(cy + j, cells);
      const h = (k: number) => hash2(wx, wy, seed + k);
      const px = cx + i + 0.5 + (h(1) - 0.5) * 0.9;
      const py = cy + j + 0.5 + (h(2) - 0.5) * 0.9;
      const angle = h(3) * Math.PI * 2;
      const length = 0.62 + h(4) * 0.38;
      const width = length * (0.34 + h(5) * 0.1);
      const dx = x - px;
      const dy = y - py;
      const lx = dx * Math.cos(angle) + dy * Math.sin(angle);
      const ly = -dx * Math.sin(angle) + dy * Math.cos(angle);
      const t = lx / length;
      if (Math.abs(t) >= 1) continue;
      const half = width * Math.sqrt(1 - t * t) * (t > 0 ? 1 - 0.35 * t : 1);
      if (Math.abs(ly) >= half) continue;
      const order = h(6);
      if (best && best.order > order) continue;
      const across = ly / half;
      best = { tone: h(7), dome: Math.sqrt(1 - across * across) * Math.pow(1 - t * t, 0.25), along: t, rib: Math.abs(across), order };
    }
  return best;
}

const foliage = (seed: number): Painter => {
  const tones = ['#2d5a27', '#386b2e', '#447c34', '#52893a', '#3f7531'].map(hex);
  const shoot = hex('#9ccc5c');
  const gap = hex('#13240f');
  const layers = [
    { cells: 11, seed },
    { cells: 15, seed: seed + 40 },
    { cells: 19, seed: seed + 80 },
  ];
  return (u, v) => {
    let leaf: Leaf | null = null;
    let depth = 0;
    for (const [k, layer] of layers.entries()) {
      const hit = leafAt(u, v, layer.cells, layer.seed);
      if (hit) {
        leaf = hit;
        depth = k;
      }
    }
    if (!leaf) return { color: gap, height: 0, rough: 0.95 };
    const base = tones[Math.floor(leaf.tone * tones.length)] ?? tones[0] ?? gap;
    const fresh = leaf.tone > 0.82 ? smoothstep(0.82, 1, leaf.tone) : 0;
    const vein = smoothstep(0.12, 0, leaf.rib) * 0.12;
    const light = 0.62 + leaf.dome * 0.38 + (leaf.along + 1) * 0.06 + depth * 0.08;
    const color = shade(mix(base, shoot, fresh * 0.85), light + vein);
    return { color, height: depth * 0.22 + leaf.dome * 0.55, rough: 0.5 + (1 - leaf.dome) * 0.3 };
  };
};

const clayTiles = (seed: number, tones: string[], gapTone: string): Painter => {
  const palette = tones.map(hex);
  const gap = hex(gapTone);
  const rows = 6;
  const cols = 6;
  return (u, v) => {
    const row = Math.floor(v * rows);
    const fy = v * rows - row;
    const shift = row % 2 === 1 ? 0.5 : 0;
    const x = u * cols + shift;
    const col = Math.floor(x);
    const fx = x - col;
    const id = (((col % cols) + cols) % cols) + row * cols;
    const tone = palette[Math.floor(hash2(id, 8, seed) * palette.length)] ?? gap;
    const barrel = Math.sin(fx * Math.PI);
    const lap = smoothstep(0, 0.18, fy) * (1 - smoothstep(0.82, 1, fy) * 0.6);
    const shadow = smoothstep(0.75, 1, fy);
    const grain = fbm(u, v, 24, 3, seed + 2);
    const edge = smoothstep(0, 0.06, Math.min(fx, 1 - fx));
    const color = mix(gap, shade(tone, (0.78 + barrel * 0.3) * (1 - shadow * 0.25) * (0.95 + grain * 0.1)), edge);
    return { color, height: barrel * 0.7 * lap + grain * 0.1, rough: 0.68 };
  };
};

const zinc = (seed: number): Painter => {
  const metal = hex('#b9bec2');
  const dull = hex('#9aa0a5');
  const rust = hex('#9a5a36');
  return (u, v) => {
    const ridge = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 12);
    const wear = fbm(u, v, 3, 4, seed);
    const rusty = smoothstep(0.62, 0.78, fbm(u, v, 5, 4, seed + 7)) * smoothstep(0.3, 1, v);
    let color = shade(mix(dull, metal, wear), 0.82 + ridge * 0.3);
    color = mix(color, rust, rusty * 0.7);
    return { color, height: ridge, rough: 0.42 + rusty * 0.45 };
  };
};

const bamboo = (seed: number): Painter => {
  const light = hex('#e3c48a');
  const dark = hex('#b8935a');
  const n = 10;
  return (u, v) => {
    const a = (u + v) * n;
    const b = (u - v) * n;
    const ia = Math.floor(a);
    const ib = Math.floor(b);
    const fa = a - ia;
    const fb = b - ib;
    const over = (ia + ib) % 2 === 0;
    const strip = over ? fa : fb;
    const across = over ? fb : fa;
    const bulge = Math.sin(strip * Math.PI);
    const fibre = stretched(over ? u : v, over ? v : u, 64, 8, seed);
    const color = shade(mix(dark, light, bulge * 0.7 + fibre * 0.3), 0.85 + across * 0.2);
    return { color, height: bulge * (over ? 1 : 0.7), rough: 0.82 };
  };
};

const ijuk = (seed: number): Painter => {
  const dark = hex('#14110e');
  const brown = hex('#4a3d30');
  const courses = 6;
  return (u, v) => {
    const ragged = (stretched(u, v, 90, 1, seed + 3) - 0.5) * 0.3;
    const lv = v * courses + ragged;
    const row = Math.floor(lv);
    const fy = lv - row;
    const drift = hash2(row, 2, seed) * 0.5;
    const wave = Math.sin(v * 26 + hash2(row, 5, seed) * 6) * 0.0012;
    const strand = stretched(u + drift + wave, v, 200, 2, seed + row);
    const fine = stretched(u + drift + wave * 2, v, 480, 5, seed + 50 + row);
    const clump = fbm(u + drift, v, 7, 3, seed + 9);
    const lit = smoothstep(0.25, 0.85, fy);
    const shadow = 1 - smoothstep(0, 0.2, fy);
    const tip = smoothstep(0.86, 1, fy) * smoothstep(0.5, 0.8, strand);
    const color = shade(
      mix(dark, brown, clamp01(strand * 0.45 + clump * 0.3 + lit * 0.25 + tip * 0.3)),
      (0.8 + fine * 0.4) * (1 - shadow * 0.55),
    );
    return { color, height: strand * 0.5 + fine * 0.3 + lit * 0.4 - shadow * 0.5, rough: 0.93 };
  };
};

const curb = (seed: number): Painter => {
  const black = hex('#2d2d31');
  const white = hex('#ece8de');
  return (u, v) => {
    const band = smoothstep(0.49, 0.51, u) * (1 - smoothstep(0.99, 1, u));
    const grain = fbm(u, v, 32, 3, seed);
    const chip = smoothstep(0.82, 0.9, fbm(u, v, 9, 3, seed + 5));
    const color = shade(mix(black, white, clamp01(band - chip * 0.3)), 0.9 + grain * 0.18);
    return { color, height: grain * 0.4 - chip * 0.3, rough: 0.78 };
  };
};

const andesite = (seed: number): Painter => {
  const dark = hex('#80817c');
  const light = hex('#a5a69f');
  const moss = hex('#5c6842');
  return (u, v) => {
    const mottle = fbm(u, v, 4, 4, seed);
    const grain = fbm(u, v, 40, 3, seed + 3);
    const chisel = stretched(u, v, 3, 160, seed + 5);
    const pore = smoothstep(0.86, 0.95, hash2(Math.floor(u * 220), Math.floor(v * 220), seed + 7));
    const mossy = smoothstep(0.68, 0.84, fbm(u, v, 3, 4, seed + 11));
    let color = shade(mix(dark, light, mottle * 0.7 + grain * 0.3), (0.9 + chisel * 0.14) * (1 - pore * 0.45));
    color = mix(color, moss, mossy * 0.25);
    return { color, height: grain * 0.35 + chisel * 0.25 - pore * 0.6, rough: 0.86 + pore * 0.1 };
  };
};

const WAVES = [
  [3, 1, 1],
  [-2, 3, 0.8],
  [1, -4, 0.6],
  [4, 3, 0.45],
  [-5, 1, 0.35],
  [2, 6, 0.25],
] as const;

const ripples =
  (seed: number): Painter =>
  (u, v) => {
    const warp = (fbm(u, v, 3, 3, seed + 1) - 0.5) * 2.4;
    let wave = 0;
    let total = 0;
    WAVES.forEach(([kx, ky, a], i) => {
      const phase = hash2(i, 3, seed) * Math.PI * 2;
      const s = 0.5 + 0.5 * Math.sin(Math.PI * 2 * (kx * u + ky * v) + phase + warp * (1 + i * 0.3));
      wave += a * s * s;
      total += a;
    });
    const chop = fbm(u, v, 12, 3, seed + 8);
    const froth = smoothstep(0.56, 0.78, fbm(u + warp * 0.05, v, 6, 3, seed + 13));
    const foam = Math.round(clamp01(froth * (0.7 + 0.3 * chop)) * 255);
    return { color: [foam, foam, foam], height: (wave / total) * 0.85 + chop * 0.15, rough: 0.08 };
  };

export const SURFACE_PAINTERS: Record<SurfaceName, PainterSpec> = {
  planks: GROUND_PAINTERS.wood_floor,
  plaster: { paint: plaster(31, '#ead9b4', '#f6ead0'), normal: 1.2 },
  plasterWhite: { paint: plaster(32, '#ebe6dc', '#f8f6f1'), normal: 1.2 },
  brick: {
    paint: blocks(4, 8, true, 0.035, 33, [hex('#b5533e'), hex('#a5473a'), hex('#c06548'), hex('#9b4236')], hex('#cfc4b4'), 0.85, 0.04),
    normal: 2.8,
  },
  roofTiles: { paint: clayTiles(34, ['#c9473d', '#b8402f', '#d4573f', '#bf4a36'], '#6e2a22'), normal: 3 },
  roofGray: { paint: clayTiles(35, ['#6f7884', '#7c8590', '#67707b', '#77808a'], '#3d434a'), normal: 3 },
  zinc: { paint: zinc(36), normal: 3.2 },
  bamboo: { paint: bamboo(37), normal: 2.6 },
  stone: GROUND_PAINTERS.stone,
  rock: GROUND_PAINTERS.cliff,
  soil: GROUND_PAINTERS.dirt,
  asphalt: GROUND_PAINTERS.asphalt,
  paving: { paint: pavers(43, PAVING.surfaceMeters, hexPaver), normal: 4 },
  curb: { paint: curb(38), normal: 1.8 },
  water: { paint: ripples(39), normal: 6 },
  andesite: { paint: andesite(40), normal: 2.4 },
  bambooCulm: { paint: bambooCulm(41), normal: 2.4 },
  woodFine: GROUND_PAINTERS.wood_floor,
  fabric: GROUND_PAINTERS.carpet,
  ijuk: { paint: ijuk(42), normal: 3.4 },
  foliage: { paint: foliage(44), normal: 2.6 },
  ceramic: GROUND_PAINTERS.ceramic,
};

export const SURFACE_PHOTOS: Partial<Record<SurfaceName, PhotoSpec>> = {
  planks: { id: 'WoodSiding008', tiles: 1 },
  plaster: { id: 'Plaster001', tiles: 1, gray: 0.86 },
  plasterWhite: { id: 'Plaster002', tiles: 1, gray: 0.9 },
  brick: { id: 'Bricks085', tiles: 1 },
  roofTiles: { id: 'RoofingTiles014A', tiles: 1 },
  roofGray: { id: 'RoofingTiles014A', tiles: 1, gray: 0.62 },
  zinc: { id: 'CorrugatedSteel005', tiles: 1, rough: [0.25, 0.85] },
  woodFine: { id: 'Wood049', tiles: 1, normal: 0.5 },
  fabric: { id: 'Fabric030', tiles: 1, gray: 0.8, normal: 0 },
  ceramic: { id: 'Tiles105', tiles: 1 },
};

export const GROUND_PHOTOS: Partial<Record<GroundLayer, PhotoSpec>> = {
  wood_floor: { id: 'WoodFloor051', tiles: 2 },
  ceramic: { id: 'Tiles105', tiles: 1 },
  carpet: { id: 'Carpet016', tiles: 2, gray: 0.55, tint: '#a2475a', normal: 0 },
};
