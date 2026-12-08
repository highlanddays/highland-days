import type { Rgba } from '../lib/image.ts';
import { renormalize } from './mips.ts';

export interface PhotoSpec {
  id: string;
  tiles: 1 | 2 | 4;
  gray?: number;
  gain?: number;
  ao?: number;
  rough?: [number, number];
  tint?: string;
  normal?: number;
}

export interface PhotoLayer {
  albedo: Uint8Array;
  normal: Uint8Array;
  orm: Uint8Array;
}

export type PhotoMaps = (map: string) => Rgba | null;

export const isPhoto = (spec: object): spec is PhotoSpec => 'id' in spec;

export function shrink(image: Rgba, cell: number): Uint8Array {
  const k = Math.max(image.width, image.height) / cell;
  if (!Number.isInteger(k) || k < 1 || image.width % k || image.height % k)
    throw new Error(`Foto ${String(image.width)}×${String(image.height)} px tidak bisa diperkecil ke ${String(cell)} px`);
  const w = image.width / k;
  const h = image.height / k;
  if (cell % w || cell % h) throw new Error('Sisi foto harus kelipatan pangkat dua');
  const out = new Uint8Array(cell * cell * 4);
  const area = k * k;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let dy = 0; dy < k; dy++)
          for (let dx = 0; dx < k; dx++) sum += image.data[((y * k + dy) * image.width + x * k + dx) * 4 + c] ?? 255;
        const value = Math.round(sum / area);
        for (let ty = y; ty < cell; ty += h) for (let tx = x; tx < cell; tx += w) out[(ty * cell + tx) * 4 + c] = value;
      }
  return out;
}

export function tileFlip(src: Uint8Array, cell: number, tiles: number): Uint8Array {
  const size = cell * tiles;
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const sy = cell - 1 - (y % cell);
    for (let x = 0; x < size; x++) {
      const i = (sy * cell + (x % cell)) * 4;
      out.set(src.subarray(i, i + 4), (y * size + x) * 4);
    }
  }
  return out;
}

const luminance = (data: Uint8Array, i: number) => 0.2126 * (data[i] ?? 0) + 0.7152 * (data[i + 1] ?? 0) + 0.0722 * (data[i + 2] ?? 0);

export function photoLayer(maps: PhotoMaps, spec: PhotoSpec, size: number): PhotoLayer {
  const cell = size / spec.tiles;
  const read = (name: string) => {
    const image = maps(name);
    return image ? tileFlip(shrink(image, cell), cell, spec.tiles) : null;
  };
  const color = read('Color');
  const normal = read('NormalGL');
  if (!color || !normal) throw new Error(`${spec.id}: peta Color/NormalGL tidak ada`);
  const rough = read('Roughness');
  const ao = read('AmbientOcclusion');
  const pixels = size * size;
  let mean = 0;
  if (spec.gray !== undefined) {
    for (let i = 0; i < pixels; i++) mean += luminance(color, i * 4);
    mean = mean / pixels || 1;
  }
  const albedo = new Uint8Array(pixels * 4);
  const orm = new Uint8Array(pixels * 4);
  const [lo, hi] = spec.rough ?? [0, 1];
  const tint = spec.tint ? [1, 3, 5].map((at) => parseInt(spec.tint?.slice(at, at + 2) ?? 'ff', 16) / 255) : [1, 1, 1];
  const byte = (v: number) => Math.round(Math.min(255, Math.max(0, v)));
  for (let i = 0; i < pixels; i++) {
    const k = i * 4;
    const occlusion = ao ? (ao[k] ?? 255) / 255 : 1;
    const shade = (1 - (spec.ao ?? 0.5) * (1 - occlusion)) * (spec.gain ?? 1);
    if (spec.gray === undefined) for (let c = 0; c < 3; c++) albedo[k + c] = byte((color[k + c] ?? 0) * shade);
    else for (let c = 0; c < 3; c++) albedo[k + c] = byte((luminance(color, k) / mean) * spec.gray * 255 * shade * (tint[c] ?? 1));
    albedo[k + 3] = 255;
    orm[k] = byte(occlusion * 255);
    orm[k + 1] = byte((lo + (hi - lo) * ((rough?.[k] ?? 230) / 255)) * 255);
    orm[k + 2] = 0;
    orm[k + 3] = 255;
  }
  const strength = spec.normal ?? 1;
  if (strength !== 1)
    for (let i = 0; i < pixels * 4; i += 4)
      for (let c = 0; c < 2; c++) normal[i + c] = byte(128 + ((normal[i + c] ?? 128) - 128) * strength);
  return { albedo, normal: renormalize(normal), orm };
}
