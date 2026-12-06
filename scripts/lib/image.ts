import { readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

export interface Rgba {
  width: number;
  height: number;
  data: Uint8Array;
}

export function decodeImage(bytes: Uint8Array, mime: string): Rgba {
  if (mime === 'image/png') {
    const png = PNG.sync.read(Buffer.from(bytes));
    return { width: png.width, height: png.height, data: new Uint8Array(png.data) };
  }
  if (mime === 'image/jpeg') return jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
  throw new Error(`format gambar ${mime} belum didukung`);
}

export const readImage = (path: string): Rgba =>
  decodeImage(readFileSync(path), path.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');

export function encodePng(image: Rgba): Uint8Array {
  const png = new PNG({ width: image.width, height: image.height });
  png.data = Buffer.from(image.data);
  return PNG.sync.write(png);
}

export const writePng = (path: string, image: Rgba): void => {
  writeFileSync(path, encodePng(image));
};

export const blank = (width: number, height: number, fill: readonly number[] = [0, 0, 0, 0]): Rgba => {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i++) data[i] = fill[i % 4] ?? 0;
  return { width, height, data };
};

export function sample(image: Rgba, u: number, v: number): [number, number, number, number] {
  const x = Math.min(image.width - 1, Math.max(0, u * image.width - 0.5));
  const y = Math.min(image.height - 1, Math.max(0, v * image.height - 0.5));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(image.width - 1, x0 + 1);
  const y1 = Math.min(image.height - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const at = (px: number, py: number, c: number) => image.data[(py * image.width + px) * 4 + c] ?? 0;
  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++)
    out[c] = (at(x0, y0, c) * (1 - fx) + at(x1, y0, c) * fx) * (1 - fy) + (at(x0, y1, c) * (1 - fx) + at(x1, y1, c) * fx) * fy;
  return out;
}

export function resize(image: Rgba, size: number): Rgba {
  const out = blank(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const px = sample(image, (x + 0.5) / size, (y + 0.5) / size);
      out.data.set(px.map(Math.round), (y * size + x) * 4);
    }
  return out;
}
