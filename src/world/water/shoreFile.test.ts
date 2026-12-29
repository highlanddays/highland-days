import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readChunk, readWorld, WORLD_DIR } from '../../../tests/world-files';
import { heightfieldOf } from '../map/logic';
import { applyChunk, openStream } from '../vector/load';
import { chunkFile } from '../vector/stream';
import { cropShore, decodeShore, encodeShore, shoreFile } from './shoreFile';
import { fieldDistance, nearSea, shoreField, type ShoreField } from './swash';

const toy = (): ShoreField => {
  const cols = 12;
  const rows = 10;
  const data = new Uint8Array(cols * rows).fill(255);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (j >= 6) data[j * cols + i] = 0;
  for (let i = 2; i < 9; i++) {
    data[5 * cols + i] = 90;
    data[6 * cols + i] = 40;
  }
  return { x0: 0, z0: 0, cols, rows, cell: 0.5, max: 6, deep: 3, data };
};

describe('medan pantai dipanggang saat build (P1B-37a2b)', { timeout: 60_000 }, () => {
  it('dipotong ke kotak sekitar garis pantai; jarak di dalam & di luar kotak tetap sama', () => {
    const f = toy();
    const c = cropShore(f);
    expect(c.cols * c.rows).toBeLessThan(f.cols * f.rows);
    expect([c.x0, c.z0]).toEqual([0.5, 2]);
    for (let z = 0; z <= 5; z += 0.25)
      for (let x = 0; x <= 6; x += 0.25) expect(fieldDistance(c, x, z)).toBeCloseTo(fieldDistance(f, x, z), 5);
  });

  it('bulat-balik berkas; berkas rusak ditolak', () => {
    const c = cropShore(toy());
    expect(decodeShore(encodeShore(c))).toEqual(c);
    const bad = encodeShore(c);
    bad[0] = 0;
    expect(() => decodeShore(bad)).toThrow('penanda');
    expect(() => decodeShore(encodeShore(c).slice(0, 40))).toThrow('ukuran');
  });

  it('berkas pantai Bandung sama dengan dihitung dari seluruh peta, kecil, dan ditandai di indeks', () => {
    const index = readWorld('bandung.json') as { shore?: boolean };
    expect(index.shore).toBe(true);
    const raw = readFileSync(`${WORLD_DIR}/${shoreFile('bandung')}`);
    expect(raw.length).toBeLessThan(64 * 1024);
    const baked = decodeShore(gunzipSync(raw));
    const { stream } = openStream(index);
    if (!stream) throw new Error('indeks tidak terbaca');
    for (const c of stream.index.chunks) applyChunk(stream, readChunk(chunkFile('bandung', c.cx, c.cz)));
    const full = shoreField(heightfieldOf(stream.area), nearSea(stream.area));
    if (!full) throw new Error('pantai kosong');
    let worst = 0;
    let sum = 0;
    let n = 0;
    for (let z = 0; z < 320; z += 1.7)
      for (let x = 0; x < 320; x += 1.7) {
        const d = Math.abs(fieldDistance(baked, x, z) - fieldDistance(full, x, z));
        worst = Math.max(worst, d);
        sum += d;
        n++;
      }
    const step = (baked.max + baked.deep) / 255;
    expect(worst).toBeLessThan(step * 3);
    expect(sum / n).toBeLessThan(step / 10);
  });
});
