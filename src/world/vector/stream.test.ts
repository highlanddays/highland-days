import { describe, expect, it } from 'vitest';
import { bakeVector } from './bake';
import { fromBase64 } from './codec';
import { fetchBaked, readBaked } from './load';
import { streamChunkSchema, streamIndexSchema, type BakedArea } from './schema';
import { chunkFile, emptyGrid, joinBaked, pasteChunk, planes, spanOf, splitBaked } from './stream';

const source = {
  id: 'uji_pulau',
  width: 150,
  height: 90,
  settings: { relief: 0, stream: true },
  shapes: [
    {
      kind: 'coast',
      points: [
        [10, 8],
        [140, 10],
        [138, 82],
        [12, 80],
      ],
    },
    {
      kind: 'river',
      points: [
        [30, 30],
        [70, 50],
        [120, 88],
      ],
    },
    { kind: 'field', x: 80, y: 20, w: 6, h: 4 },
  ],
  objects: [{ kind: 'spawn', x: 40, y: 40, props: { id: 'start' } }],
};

const baked = (): BakedArea => {
  const { baked: b, issues } = bakeVector(source);
  expect(issues).toEqual([]);
  if (!b) throw new Error('gagal panggang');
  return b;
};

describe('dunia per chunk untuk streaming (P1B-09a)', () => {
  it('membelah area jadi indeks + file per chunk 64 m yang lolos skema', () => {
    const b = baked();
    const { index, chunks } = splitBaked(b);
    expect(streamIndexSchema.parse(index).chunks).toHaveLength(6);
    expect(index).not.toHaveProperty('grid');
    for (const c of chunks) expect(streamChunkSchema.safeParse(c).success).toBe(true);
    expect(chunkFile('uji_pulau', 2, 1)).toBe('uji_pulau/2-1.json');
  });

  it('menyambung lagi chunk menghasilkan area yang sama persis', () => {
    const b = baked();
    const { index, chunks } = splitBaked(b);
    expect(joinBaked(index, [...chunks].reverse())).toEqual({ ...b, chunks: [...b.chunks].reverse() });
    expect(readBaked(joinBaked(index, chunks)).area?.terrain).toEqual(readBaked(b).area?.terrain);
  });

  it('chunk tepi yang terpotong ukuran peta tetap pas (150 × 90 m)', () => {
    const p = planes(baked());
    expect(spanOf(p.terrain, 64, 2, 1)).toEqual({ x0: 128, y0: 64, w: 22, h: 26 });
    expect(spanOf(p.ledges, 64, 2, 1)).toEqual({ x0: 256, y0: 128, w: 44, h: 52 });
    expect(spanOf(p.flow, 64, 3, 0).w).toBe(0);
  });

  it('chunk yang belum dimuat terisi nilai bawaan; chunk yang dimuat menimpa bagiannya saja', () => {
    const b = baked();
    const { index, chunks } = splitBaked(b);
    const grid = emptyGrid(index, { terrain: 7 });
    const first = chunks.find((c) => c.cx === 0 && c.cz === 0);
    if (!first) throw new Error('chunk 0-0 hilang');
    pasteChunk(grid, index, first);
    const full = fromBase64(b.grid.terrain);
    expect(grid.terrain[10 * 150 + 10]).toBe(full[10 * 150 + 10]);
    expect(grid.terrain[70 * 150 + 100]).toBe(7);
  });

  it('pemuat game mengambil semua file chunk dari indeks; format lama diteruskan apa adanya', async () => {
    const b = baked();
    const { index, chunks } = splitBaked(b);
    const asked: string[] = [];
    const joined = await fetchBaked(index, (file) => {
      asked.push(file);
      return Promise.resolve(chunks.find((c) => chunkFile('uji_pulau', c.cx, c.cz) === file));
    });
    expect(asked).toHaveLength(6);
    expect(readBaked(joined).issues).toEqual([]);
    expect(await fetchBaked(b, () => Promise.reject(new Error('tidak boleh dipanggil')))).toBe(b);
  });
});
