import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readChunk, readWorld, WORLD_DIR } from '../../../tests/world-files';
import { CHUNK_BUNDLE, CHUNK_PACK } from '../../config/world';
import { bakeVector } from './bake';
import { chunkBytes, decodeBundle, decodeChunk, encodeBundle, encodeChunk, gunzip, type ChunkBytes } from './pack';
import { streamIndexSchema } from './schema';
import { bundleFile, bundleOf, GRID_KEYS, splitBaked } from './stream';

const sample = (): ChunkBytes[] => {
  const { baked } = bakeVector({
    id: 'uji_biner',
    width: 100,
    height: 70,
    settings: { relief: 0, stream: true },
    shapes: [
      {
        kind: 'coast',
        points: [
          [6, 6],
          [94, 8],
          [92, 64],
          [8, 62],
        ],
      },
      {
        kind: 'pond',
        spring: true,
        points: [
          [18, 18],
          [22, 18],
          [22, 22],
          [18, 22],
        ],
      },
      {
        kind: 'river',
        points: [
          [20, 20],
          [60, 40],
          [96, 66],
        ],
      },
    ],
    objects: [{ kind: 'spawn', x: 30, y: 30, props: { id: 'start' } }],
  });
  if (!baked) throw new Error('gagal panggang');
  return splitBaked(baked).chunks.map(chunkBytes);
};

const first = (): ChunkBytes => {
  const [c] = sample();
  if (!c) throw new Error('chunk uji kosong');
  return c;
};

describe('chunk biner ringkas (P1B-37a1)', { timeout: 60_000 }, () => {
  it('bulat-balik: tinggi bergeser paling jauh 5 mm, splat & grid sama persis', () => {
    for (const c of sample()) {
      const back = decodeChunk(encodeChunk(c));
      expect({ cx: back.cx, cz: back.cz, cols: back.cols, rows: back.rows }).toEqual({ cx: c.cx, cz: c.cz, cols: c.cols, rows: c.rows });
      let worst = 0;
      for (let i = 0; i < c.heights.length; i++) worst = Math.max(worst, Math.abs((back.heights[i] ?? 0) - (c.heights[i] ?? 0)));
      expect(worst).toBeLessThanOrEqual(0.5 / CHUNK_PACK.heightScale + 1e-6);
      expect(back.splat).toEqual(c.splat);
      for (const k of GRID_KEYS) expect(back.grid[k]).toEqual(c.grid[k]);
    }
  });

  it('tepi chunk bersebelahan tetap setinggi persis setelah dibulatkan', () => {
    const chunks = sample().map((c) => decodeChunk(encodeChunk(c)));
    const at = (cx: number, cz: number) => chunks.find((c) => c.cx === cx && c.cz === cz);
    const a = at(0, 0);
    const b = at(1, 0);
    if (!a || !b) throw new Error('chunk uji kurang');
    for (let j = 0; j <= a.rows; j++) expect(b.heights[j * (b.cols + 1)]).toBe(a.heights[j * (a.cols + 1) + a.cols]);
  });

  it('berkas rusak, terpotong, atau versi lain ditolak dengan jelas', () => {
    const good = encodeChunk(first());
    const wrong = good.slice();
    wrong[0] = 0;
    expect(() => decodeChunk(wrong)).toThrow('penanda');
    const version = good.slice();
    version[4] = 9;
    expect(() => decodeChunk(version)).toThrow('versi');
    expect(() => decodeChunk(good.slice(0, good.length - 3))).toThrow('terpotong');
    expect(() => decodeChunk(new Uint8Array([...good, 1]))).toThrow('sisa');
  });

  it('tinggi di luar jangkauan int16 per cm ditolak saat membangun, bukan diam-diam salah', () => {
    const c = first();
    const heights = c.heights.slice();
    heights[3] = 400;
    expect(() => encodeChunk({ ...c, heights })).toThrow('jangkauan');
  });

  it('gzip dibuka DecompressionStream seperti di browser', async () => {
    const raw = encodeChunk(first());
    expect(await gunzip(gzipSync(raw))).toEqual(raw);
  });

  it('chunk Bandung dipaketkan per 4×4 chunk, rata-rata di bawah anggaran per chunk dan terbaca utuh (P1B-37b2b2a)', () => {
    const index = streamIndexSchema.parse(readWorld('bandung.json'));
    const files = readdirSync(`${WORLD_DIR}/bandung`);
    expect(files.every((f) => f.endsWith('.bin'))).toBe(true);
    const packs = new Set(index.chunks.map(({ cx, cz }) => bundleOf(cx, cz)).map(({ bx, bz }) => bundleFile('bandung', bx, bz)));
    expect(
      files
        .filter((f) => f.startsWith('pack-'))
        .map((f) => `bandung/${f}`)
        .sort(),
    ).toEqual([...packs].sort());
    expect(files.filter((f) => !f.startsWith('pack-') && !f.startsWith('far-'))).toEqual(['shore.bin']);
    let total = 0;
    for (const file of packs) {
      const entries = decodeBundle(readFileSync(`${WORLD_DIR}/${file}`));
      expect(entries.size).toBeLessThanOrEqual(CHUNK_BUNDLE.side ** 2);
      for (const data of entries.values()) {
        expect(data[0]).toBe(0x1f);
        total += data.length;
      }
    }
    for (const { cx, cz } of index.chunks) {
      const c = readChunk('bandung', cx, cz);
      expect([c.cx, c.cz]).toEqual([cx, cz]);
      expect(c.heights.length).toBe((c.cols + 1) * (c.rows + 1));
    }
    expect(total / index.chunks.length).toBeLessThan(CHUNK_PACK.budget);
  });

  it('paket chunk menyimpan & membuka setiap isi apa adanya, menolak berkas rusak', () => {
    const entries = [
      { cx: 4, cz: 0, data: new Uint8Array([1, 2, 3]) },
      { cx: 5, cz: 1, data: new Uint8Array([]) },
      { cx: 7, cz: 3, data: new Uint8Array([9]) },
    ];
    const bytes = encodeBundle(entries);
    const back = decodeBundle(bytes);
    expect([...back.keys()]).toEqual(['4:0', '5:1', '7:3']);
    expect([...back.values()].map((d) => [...d])).toEqual([[1, 2, 3], [], [9]]);
    const wrong = bytes.slice();
    wrong[0] = 0;
    expect(() => decodeBundle(wrong)).toThrow('penanda');
    expect(() => decodeBundle(bytes.slice(0, bytes.length - 1))).toThrow('terpotong');
  });
});
