import { CHUNK_BUNDLE, CHUNK_PACK } from '../../config/world';
import { bytesOf, fromBase64, toBase64 } from './codec';
import type { PlacedObject, PlacedRect, StreamChunk } from './schema';
import { GRID_KEYS, type GridKey } from './stream';

export interface ChunkBytes {
  cx: number;
  cz: number;
  cols: number;
  rows: number;
  heights: Float32Array;
  splat: Uint8Array;
  grid: Record<GridKey, Uint8Array>;
  objects: PlacedObject[];
  collisions: PlacedRect[];
}

const HEAD = 16;
const LIMIT = 32767;

const gridOf = (f: (k: GridKey) => Uint8Array): Record<GridKey, Uint8Array> =>
  Object.fromEntries(GRID_KEYS.map((k) => [k, f(k)])) as Record<GridKey, Uint8Array>;

export function chunkBytes(c: StreamChunk): ChunkBytes {
  const h = fromBase64(c.heights);
  return {
    cx: c.cx,
    cz: c.cz,
    cols: c.cols,
    rows: c.rows,
    heights: new Float32Array(h.buffer, h.byteOffset, h.byteLength / 4),
    splat: fromBase64(c.splat),
    grid: gridOf((k) => fromBase64(c.grid[k])),
    objects: c.objects ?? [],
    collisions: c.collisions ?? [],
  };
}

export const streamChunk = (c: ChunkBytes): StreamChunk => ({
  cx: c.cx,
  cz: c.cz,
  cols: c.cols,
  rows: c.rows,
  heights: toBase64(bytesOf(c.heights)),
  splat: toBase64(c.splat),
  grid: Object.fromEntries(GRID_KEYS.map((k) => [k, toBase64(c.grid[k])])) as StreamChunk['grid'],
  objects: c.objects,
  collisions: c.collisions,
});

const predict = (q: ArrayLike<number>, i: number, x: number, side: number): number =>
  x > 0 ? (q[i - 1] ?? 0) : i >= side ? (q[i - side] ?? 0) : 0;

export function encodeChunk(c: ChunkBytes): Uint8Array {
  const side = c.cols + 1;
  const n = side * (c.rows + 1);
  if (c.heights.length !== n || c.splat.length !== n * 3) throw new Error(`chunk ${String(c.cx)}-${String(c.cz)}: ukuran data tidak cocok`);
  const placed = new TextEncoder().encode(JSON.stringify({ objects: c.objects, collisions: c.collisions }));
  const extra = GRID_KEYS.reduce((sum, k) => sum + 4 + c.grid[k].length, 0) + 4 + placed.length;
  const out = new Uint8Array(HEAD + n * 2 + n * 3 + extra);
  const view = new DataView(out.buffer);
  view.setUint32(0, CHUNK_PACK.magic, true);
  view.setUint16(4, CHUNK_PACK.version, true);
  view.setUint16(6, c.cx, true);
  view.setUint16(8, c.cz, true);
  view.setUint16(10, c.cols, true);
  view.setUint16(12, c.rows, true);
  const q = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    q[i] = Math.round((c.heights[i] ?? 0) * CHUNK_PACK.heightScale);
    if (Math.abs(q[i] ?? 0) > LIMIT) throw new Error(`chunk ${String(c.cx)}-${String(c.cz)}: tinggi di luar jangkauan`);
  }
  let at = HEAD;
  for (let i = 0; i < n; i++, at += 2) {
    const d = (q[i] ?? 0) - predict(q, i, i % side, side);
    if (Math.abs(d) > LIMIT) throw new Error(`chunk ${String(c.cx)}-${String(c.cz)}: beda tinggi terlalu besar`);
    view.setInt16(at, d, true);
  }
  out.set(c.splat, at);
  at += c.splat.length;
  for (const k of GRID_KEYS) {
    view.setUint32(at, c.grid[k].length, true);
    out.set(c.grid[k], at + 4);
    at += 4 + c.grid[k].length;
  }
  view.setUint32(at, placed.length, true);
  out.set(placed, at + 4);
  return out;
}

export function decodeChunk(bytes: Uint8Array): ChunkBytes {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fail = (why: string): never => {
    throw new Error(`berkas chunk rusak: ${why}`);
  };
  if (bytes.length < HEAD || view.getUint32(0, true) !== CHUNK_PACK.magic) fail('penanda salah');
  if (view.getUint16(4, true) !== CHUNK_PACK.version) fail('versi tidak dikenal');
  const cols = view.getUint16(10, true);
  const rows = view.getUint16(12, true);
  const side = cols + 1;
  const n = side * (rows + 1);
  if (bytes.length < HEAD + n * 5) fail('terpotong');
  const q = new Int32Array(n);
  const heights = new Float32Array(n);
  let at = HEAD;
  for (let i = 0; i < n; i++, at += 2) {
    q[i] = predict(q, i, i % side, side) + view.getInt16(at, true);
    heights[i] = (q[i] ?? 0) / CHUNK_PACK.heightScale;
  }
  const splat = bytes.slice(at, at + n * 3);
  at += n * 3;
  const part = () => {
    if (at + 4 > bytes.length) fail('terpotong');
    const len = view.getUint32(at, true);
    if (at + 4 + len > bytes.length) fail('terpotong');
    const out = bytes.slice(at + 4, at + 4 + len);
    at += 4 + len;
    return out;
  };
  const grid = gridOf(part);
  const placed = JSON.parse(new TextDecoder().decode(part())) as { objects: PlacedObject[]; collisions: PlacedRect[] };
  if (at !== bytes.length) fail('sisa data tak dikenal');
  return {
    cx: view.getUint16(6, true),
    cz: view.getUint16(8, true),
    cols,
    rows,
    heights,
    splat,
    grid,
    objects: placed.objects,
    collisions: placed.collisions,
  };
}

export async function gunzip(data: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export interface BundleEntry {
  cx: number;
  cz: number;
  data: Uint8Array;
}

const BUNDLE_HEAD = 8;
const BUNDLE_ENTRY = 12;

export function encodeBundle(entries: readonly BundleEntry[]): Uint8Array {
  const table = BUNDLE_HEAD + entries.length * BUNDLE_ENTRY;
  const out = new Uint8Array(table + entries.reduce((sum, e) => sum + e.data.length, 0));
  const view = new DataView(out.buffer);
  view.setUint32(0, CHUNK_BUNDLE.magic, true);
  view.setUint16(4, CHUNK_BUNDLE.version, true);
  view.setUint16(6, entries.length, true);
  let at = table;
  entries.forEach((e, i) => {
    const row = BUNDLE_HEAD + i * BUNDLE_ENTRY;
    view.setUint16(row, e.cx, true);
    view.setUint16(row + 2, e.cz, true);
    view.setUint32(row + 4, at, true);
    view.setUint32(row + 8, e.data.length, true);
    out.set(e.data, at);
    at += e.data.length;
  });
  return out;
}

export function decodeBundle(bytes: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fail = (why: string): never => {
    throw new Error(`berkas paket chunk rusak: ${why}`);
  };
  if (bytes.length < BUNDLE_HEAD || view.getUint32(0, true) !== CHUNK_BUNDLE.magic) fail('penanda salah');
  if (view.getUint16(4, true) !== CHUNK_BUNDLE.version) fail('versi tidak dikenal');
  const count = view.getUint16(6, true);
  if (bytes.length < BUNDLE_HEAD + count * BUNDLE_ENTRY) fail('terpotong');
  const out = new Map<string, Uint8Array>();
  for (let i = 0; i < count; i++) {
    const row = BUNDLE_HEAD + i * BUNDLE_ENTRY;
    const at = view.getUint32(row + 4, true);
    const len = view.getUint32(row + 8, true);
    if (at + len > bytes.length) fail('terpotong');
    out.set(`${String(view.getUint16(row, true))}:${String(view.getUint16(row + 2, true))}`, bytes.subarray(at, at + len));
  }
  return out;
}
