import { blank, type Rgba } from '../../lib/image.ts';
import { clamp01, fbm, hash2, smoothstep } from '../../textures/noise.ts';
import { hex, mix, normalFromHeight, paintWith, shade, stretched, type Painter, type Rgb } from '../../textures/paint.ts';
import type { LeafSource } from '../foliage/cluster.ts';

export interface BarkMaps {
  color: Rgba;
  normal: Rgba;
  orm: Rgba;
}

function barkFrom(paint: Painter, normal: number, size: number): BarkMaps {
  const layer = paintWith({ paint, normal }, size);
  const orm = blank(size, size, [255, 255, 0, 255]);
  layer.rough.forEach((r, i) => (orm.data[i * 4 + 1] = Math.round(clamp01(r) * 255)));
  return {
    color: { width: size, height: size, data: new Uint8Array(layer.albedo) },
    normal: { width: size, height: size, data: new Uint8Array(normalFromHeight(layer.height, size, normal)) },
    orm,
  };
}

const wrapDistance = (v: number) => Math.min(v, 1 - v);

export const bambooCulm = (seed: number): Painter => {
  const green = hex('#78a24a');
  const olive = hex('#9fae62');
  const node = hex('#a08a4a');
  const wax = hex('#c9d2b4');
  return (u, v) => {
    const d = wrapDistance(v);
    const ring = Math.exp(-((d / 0.012) ** 2));
    const waxBand = smoothstep(0.03, 0.08, 1 - v) * smoothstep(0.2, 0.08, 1 - v);
    const streak = stretched(u, v, 96, 3, seed);
    const patch = smoothstep(0.55, 0.8, fbm(u, v, 3, 4, seed + 5));
    let color = shade(mix(green, olive, patch * 0.6), 0.9 + streak * 0.2);
    color = mix(color, wax, waxBand * 0.55);
    color = mix(color, node, ring * 0.8);
    return { color, height: ring * 1.2 + streak * 0.15, rough: 0.45 + ring * 0.25 };
  };
};

export const bananaStem = (seed: number): Painter => {
  const green = hex('#6f8f3e');
  const pale = hex('#a7b36a');
  const dry = hex('#7a5a34');
  return (u, v) => {
    const fibre = stretched(u, v, 128, 4, seed);
    const sheath = stretched(u, v, 6, 2, seed + 3);
    const dryness = smoothstep(0.6, 0.82, fbm(u, v * 0.5, 4, 4, seed + 9) * 0.6 + sheath * 0.4);
    const speck = smoothstep(0.93, 0.97, hash2(Math.floor(u * 180), Math.floor(v * 60), seed + 11));
    let color = shade(mix(green, pale, sheath * 0.5), 0.86 + fibre * 0.24);
    color = mix(color, dry, dryness * 0.85);
    color = shade(color, 1 - speck * 0.35);
    return { color, height: fibre * 0.5 + sheath * 0.4, rough: 0.7 + dryness * 0.2 };
  };
};

export function bambooLeaves(size: number, seed: number): LeafSource {
  const color = blank(size, size);
  const opacity = blank(size, size, [0, 0, 0, 255]);
  const normal = blank(size, size, [128, 128, 255, 255]);
  const roughness = blank(size, size, [210, 210, 210, 255]);
  const cols = 4;
  const rows = 2;
  const slotW = size / cols;
  const slotH = size / rows;
  const straw = hex('#b5b25a');
  const tones: Rgb[] = [hex('#5b8f34'), hex('#6a9a3a'), hex('#4f8030'), hex('#76a444')];
  for (let slot = 0; slot < cols * rows; slot++) {
    const ox = (slot % cols) * slotW;
    const oy = Math.floor(slot / cols) * slotH;
    const tone = tones[slot % tones.length] ?? tones[0] ?? [90, 140, 50];
    const yellow = hash2(slot, 1, seed) * 0.35;
    const length = slotH * (0.82 + 0.12 * hash2(slot, 2, seed));
    const width = slotW * (0.22 + 0.06 * hash2(slot, 3, seed));
    const cx = ox + slotW / 2;
    const base = oy + slotH * 0.95;
    for (let y = Math.floor(base - length); y < base; y++)
      for (let x = Math.floor(cx - width); x < cx + width; x++) {
        const t = (base - y) / length;
        const stalk = t < 0.05;
        const half = stalk ? 2 : width * 0.5 * Math.sin(Math.PI * Math.min(1, (t - 0.05) / 0.95) ** 0.65) ** 0.9;
        const dx = (x + 0.5 - cx) / Math.max(1, half);
        if (Math.abs(dx) > 1) continue;
        const i = (y * size + x) * 4;
        const vein = 0.5 + 0.5 * Math.cos(dx * Math.PI * 6);
        const rib = Math.exp(-((dx / 0.12) ** 2));
        let c = shade(tone, 0.9 + vein * 0.08 + rib * 0.12);
        c = mix(c, straw, yellow * smoothstep(0.6, 1, t));
        color.data.set([c[0], c[1], c[2], 255], i);
        opacity.data.set([255, 255, 255, 255], i);
        const nx = Math.round(128 + dx * 40);
        normal.data.set([nx, 128, 245, 255], i);
      }
  }
  return { color, opacity, normal, roughness };
}

export function bananaLeaf(size: number, seed: number): Rgba {
  const image = blank(size, size);
  const deep = hex('#3f7a2a');
  const light = hex('#6fa83e');
  const rib = hex('#c4c97a');
  const dry = hex('#8a7040');
  const tears = 22;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const d = Math.abs(u - 0.5) * 2;
      const along = v + d * 0.18;
      const k = along * tears;
      const index = Math.floor(k);
      const frac = k - index;
      const torn = hash2(index, 0, seed) < 0.55;
      const depth = 0.25 + 0.7 * hash2(index, 1, seed);
      const gap = 0.04 + 0.04 * hash2(index, 2, seed);
      const ragged = 0.97 - 0.05 * fbm(u * 0.3, v, 24, 2, seed + 4);
      if ((torn && frac < gap && d > 1 - depth) || d > ragged) continue;
      const midrib = Math.exp(-((d / 0.035) ** 2));
      const vein = 0.5 + 0.5 * Math.cos(along * Math.PI * 2 * 140);
      const tone = fbm(u, v, 4, 3, seed + 7);
      let color = shade(mix(deep, light, 0.35 + 0.4 * tone + 0.25 * (1 - d)), 0.94 + vein * 0.08);
      color = mix(color, rib, midrib * 0.85);
      const edge = smoothstep(ragged - 0.08, ragged, d) + (torn ? smoothstep(1 - depth + 0.1, 1 - depth, d) * 0.6 : 0);
      color = mix(color, dry, clamp01(edge) * 0.6);
      image.data.set([color[0], color[1], color[2], 255], (y * size + x) * 4);
    }
  return image;
}

export const PROCEDURAL_BARK: Record<string, (size: number) => BarkMaps> = {
  BambooCulm: (size) => barkFrom(bambooCulm(71), 2.4, size),
  BananaStem: (size) => barkFrom(bananaStem(73), 1.6, size),
};

export const PROCEDURAL_LEAF: Record<string, (size: number) => LeafSource> = {
  BambooLeaf: (size) => bambooLeaves(size, 79),
};

export const PROCEDURAL_BLADE: Record<string, (size: number) => Rgba> = {
  BananaLeaf: (size) => bananaLeaf(size, 83),
};
