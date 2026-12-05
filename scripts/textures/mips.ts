export type MapKind = 'albedo' | 'normal' | 'orm';

export function downsample(src: Uint8Array, size: number): Uint8Array {
  const half = Math.max(1, size >> 1);
  if (size === 1) return src.slice();
  const out = new Uint8Array(half * half * 4);
  for (let y = 0; y < half; y++)
    for (let x = 0; x < half; x++)
      for (let c = 0; c < 4; c++) {
        const at = (dx: number, dy: number) => src[((y * 2 + dy) * size + x * 2 + dx) * 4 + c] ?? 0;
        out[(y * half + x) * 4 + c] = Math.round((at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4);
      }
  return out;
}

export function renormalize(rgba: Uint8Array): Uint8Array {
  const out = rgba.slice();
  for (let i = 0; i < out.length; i += 4) {
    const x = (out[i] ?? 128) / 127.5 - 1;
    const y = (out[i + 1] ?? 128) / 127.5 - 1;
    const z = (out[i + 2] ?? 255) / 127.5 - 1;
    const len = Math.hypot(x, y, z) || 1;
    out[i] = Math.round((x / len + 1) * 127.5);
    out[i + 1] = Math.round((y / len + 1) * 127.5);
    out[i + 2] = Math.round((z / len + 1) * 127.5);
  }
  return out;
}

export function mipChain(src: Uint8Array, size: number, kind: MapKind): Uint8Array[] {
  const chain = [src];
  for (let s = size; s > 1; s >>= 1) {
    const next = downsample(chain[chain.length - 1] ?? src, s);
    chain.push(kind === 'normal' ? renormalize(next) : next);
  }
  return chain;
}

export function packOrm(rough: Float32Array, ao = 1, metal = 0): Uint8Array {
  const out = new Uint8Array(rough.length * 4);
  const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  rough.forEach((r, i) => {
    out[i * 4] = byte(ao);
    out[i * 4 + 1] = byte(r);
    out[i * 4 + 2] = byte(metal);
    out[i * 4 + 3] = 255;
  });
  return out;
}

export const sizesFor = (source: number, tiers: readonly number[]): number[] =>
  [...new Set(tiers.map((t) => Math.min(t, source)))].sort((a, b) => a - b);

export const levelsFrom = (chain: readonly Uint8Array[], source: number, size: number): Uint8Array[] =>
  chain.slice(Math.round(Math.log2(source / size)));
