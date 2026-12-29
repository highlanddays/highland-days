import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { STREAM, WORLD_VECTOR } from '../../config/world';
import { heightAt } from '../map/height';
import { CellPages } from '../map/pages';
import { farmAt, kindAt, terrainSize, tileBytes } from '../map/tiles';
import { applyChunk, openStream, streamBytes } from '../vector/load';
import type { ChunkBytes } from '../vector/pack';
import { GRID_KEYS, planes, spanOf } from '../vector/stream';
import { ChunkStreamer } from './streamer';

const SIDE = 35;
const CHUNK = WORLD_VECTOR.chunk;
const CELL = 0.5;
const W = SIDE * CHUNK;
const PER = CHUNK / CELL;
const lift = (cx: number, cz: number) => cx * 0.5 + cz * 0.25;

const index = {
  version: 2,
  id: 'uji_luas',
  width: W,
  height: W,
  cell: CELL,
  chunk: CHUNK,
  layers: ['grass'],
  settings: { stream: true },
  chunks: Array.from({ length: SIDE * SIDE }, (_, k) => ({ cx: k % SIDE, cz: Math.floor(k / SIDE) })),
  collisions: [],
  objects: [{ id: 1, kind: 'spawn', name: '', x: 10, y: 10, w: 0, h: 0, props: { id: 'start' } }],
};

const chunkOf = (cx: number, cz: number): ChunkBytes => {
  const p = planes(index);
  const n = (PER + 1) * (PER + 1);
  return {
    cx,
    cz,
    cols: PER,
    rows: PER,
    heights: new Float32Array(n).fill(lift(cx, cz)),
    objects: [],
    collisions: [],
    splat: new Uint8Array(n * 3),
    grid: Object.fromEntries(
      GRID_KEYS.map((k) => {
        const s = spanOf(p[k], CHUNK, cx, cz);
        return [k, new Uint8Array(s.w * s.h * p[k].bytes)];
      }),
    ) as ChunkBytes['grid'],
  };
};

describe('memori dunia luas sebanding chunk termuat, bukan luas peta (P1B-37a2a)', { timeout: 120_000 }, () => {
  it('berjalan menyeberangi dunia 2,24 km: data sel dibuang di belakang, tetap kecil, tinggi di dekat pemain benar', async () => {
    const { stream } = openStream(index);
    if (!stream) throw new Error('indeks dunia uji tidak terbaca');
    expect(stream.area.field?.data).toBeInstanceOf(CellPages);
    expect(streamBytes(stream)).toBe(0);
    const dropped: string[] = [];
    const streamer = new ChunkStreamer(
      stream,
      {
        fetchChunk: (f) => {
          const [cx = 0, cz = 0] = (/(\d+)-(\d+)\.bin$/.exec(f) ?? []).slice(1).map(Number);
          return Promise.resolve(chunkOf(cx, cz));
        },
        build: () => new Group(),
        dispose: (g) => g.removeFromParent(),
        onData: () => undefined,
        onDrop: (k) => dropped.push(k),
      },
      STREAM,
    );
    let peak = 0;
    for (let x = 40; x < W - 40; x += 16) {
      const z = x * 0.8;
      streamer.update(x, z, 3.5, 2.8, Infinity);
      for (let i = 0; i < 4; i++) await Promise.resolve();
      peak = Math.max(peak, streamBytes(stream));
      const field = stream.area.field;
      const at = { cx: Math.floor(x / CHUNK), cz: Math.floor(z / CHUNK) };
      if (field && stream.loaded.has(`${String(at.cx)}:${String(at.cz)}`)) expect(heightAt(field, x, z)).toBeCloseTo(lift(at.cx, at.cz), 5);
    }
    const page = (PER + 1) * (PER + 1) * (4 + 3) + PER * PER;
    expect(dropped.length).toBeGreaterThan(SIDE);
    expect(stream.loaded.size).toBeLessThanOrEqual(STREAM.data);
    expect(peak).toBeLessThanOrEqual(STREAM.data * page);
    expect(peak).toBeLessThan((SIDE * SIDE * page) / 20);
    expect(streamer.stats().dataDropped).toBe(dropped.length);
  });

  it('data petak dunia 2,24 km berupa array bertipe: ±7 byte per petak (tingkat 16-bit P1B-37b2b1), bukan array string/angka JS (P1B-37a2c)', () => {
    const { stream } = openStream(index);
    if (!stream) throw new Error('indeks dunia uji tidak terbaca');
    const { area } = stream;
    const tiles = W * W;
    expect(area.heights).toBeInstanceOf(Int16Array);
    expect(area.farmable).toBeInstanceOf(Uint8Array);
    expect(area.flow).toBeInstanceOf(Int8Array);
    expect(Array.isArray(area.terrain)).toBe(false);
    expect(terrainSize(area.terrain)).toBe(tiles);
    expect(tileBytes(area)).toBeLessThanOrEqual(7 * tiles);
    expect(kindAt(area.terrain, 0)).toBe('grass');
    const c = chunkOf(3, 4);
    c.grid.terrain.fill(0);
    c.grid.farmable.fill(1);
    applyChunk(stream, c);
    const i = 4 * CHUNK * W + 3 * CHUNK;
    expect(farmAt(area.farmable, i)).toBe(true);
    expect(farmAt(area.farmable, i - 1)).toBe(false);
  });
});
