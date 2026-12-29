import { SHORE_FILE } from '../../config/world';
import type { ShoreField } from './swash';

const HEAD = 32;

export function cropShore(f: ShoreField): ShoreField {
  let x0 = f.cols;
  let y0 = f.rows;
  let x1 = -1;
  let y1 = -1;
  for (let j = 0; j < f.rows; j++)
    for (let i = 0; i < f.cols; i++) {
      const v = f.data[j * f.cols + i] ?? 0;
      if (v === 0 || v === 255) continue;
      x0 = Math.min(x0, i);
      y0 = Math.min(y0, j);
      x1 = Math.max(x1, i);
      y1 = Math.max(y1, j);
    }
  if (x1 < 0) return f;
  x0 = Math.max(0, x0 - 1);
  y0 = Math.max(0, y0 - 1);
  x1 = Math.min(f.cols - 1, x1 + 1);
  y1 = Math.min(f.rows - 1, y1 + 1);
  const cols = x1 - x0 + 1;
  const rows = y1 - y0 + 1;
  const data = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) data.set(f.data.subarray((y0 + j) * f.cols + x0, (y0 + j) * f.cols + x0 + cols), j * cols);
  return { ...f, x0: f.x0 + x0 * f.cell, z0: f.z0 + y0 * f.cell, cols, rows, data };
}

export function encodeShore(f: ShoreField): Uint8Array {
  const out = new Uint8Array(HEAD + f.data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, SHORE_FILE.magic, true);
  view.setUint16(4, SHORE_FILE.version, true);
  view.setUint16(6, f.cols, true);
  view.setUint16(8, f.rows, true);
  view.setFloat32(12, f.x0, true);
  view.setFloat32(16, f.z0, true);
  view.setFloat32(20, f.cell, true);
  view.setFloat32(24, f.max, true);
  view.setFloat32(28, f.deep, true);
  out.set(f.data, HEAD);
  return out;
}

export function decodeShore(bytes: Uint8Array): ShoreField {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < HEAD || view.getUint32(0, true) !== SHORE_FILE.magic) throw new Error('berkas pantai rusak: penanda salah');
  if (view.getUint16(4, true) !== SHORE_FILE.version) throw new Error('berkas pantai rusak: versi tidak dikenal');
  const cols = view.getUint16(6, true);
  const rows = view.getUint16(8, true);
  if (bytes.length !== HEAD + cols * rows) throw new Error('berkas pantai rusak: ukuran tidak cocok');
  return {
    x0: view.getFloat32(12, true),
    z0: view.getFloat32(16, true),
    cols,
    rows,
    cell: view.getFloat32(20, true),
    max: view.getFloat32(24, true),
    deep: view.getFloat32(28, true),
    data: bytes.slice(HEAD),
  };
}

export const shoreFile = (id: string): string => `${id}/${SHORE_FILE.name}`;
