import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { pulau } from '../../../tests/places';
import { readChunk } from '../../../tests/world-files';
import { openStream } from '../vector/load';
import { chunkAt, gridOf, keyOf, ring, type StreamRule } from './logic';
import { ChunkStreamer, type StreamDeps } from './streamer';
import { kindAt } from '../map/tiles';

const dir = join(import.meta.dirname, '..', '..', '..', 'public', 'assets', 'world');
const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));
const rule = { radius: 1, preload: 24, keep: 12 };
const buahbatuAt = pulau(228, 213);
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

function setup(
  fetchChunk: StreamDeps['fetchChunk'] = (cx, cz) => Promise.resolve(readChunk('bandung', cx, cz)),
  limits: StreamRule = rule,
) {
  const { stream } = openStream(read('bandung.json'));
  if (!stream) throw new Error('indeks pulau tidak terbaca');
  const asked: string[] = [];
  const data: string[] = [];
  const streamer = new ChunkStreamer(
    stream,
    {
      fetchChunk: (cx, cz) => {
        asked.push(`${String(cx)}-${String(cz)}`);
        return fetchChunk(cx, cz);
      },
      build: (_area, cx, cz) => {
        const g = new Group();
        g.name = `chunk:${String(cx)}:${String(cz)}`;
        return g;
      },
      dispose: (g) => g.removeFromParent(),
      onData: (k) => data.push(k),
    },
    limits,
  );
  return { stream, streamer, asked, data };
}

describe('ChunkStreamer (P1B-09b)', { timeout: 60_000 }, () => {
  it('awal: data 5×5 di sekitar titik muncul, mesh cincin 3×3 langsung jadi', async () => {
    const { stream, streamer, data } = setup();
    await streamer.prime(168, 176);
    expect(data).toHaveLength(25);
    expect(streamer.loadedMeshes()).toEqual(['1:1', '1:2', '1:3', '2:1', '2:2', '2:3', '3:1', '3:2', '3:3']);
    expect(streamer.root.children).toHaveLength(9);
    expect(streamer.root.children.every((g) => !g.matrixAutoUpdate && g.userData.frozen === true)).toBe(true);
    const [bx, by] = pulau(168, 176);
    await streamer.prime(bx, by);
    expect(kindAt(stream.area.terrain, by * stream.area.width + bx)).toBe('paving');
  });

  it('berjalan jauh: tiap frame paling banyak 1 chunk dibangun, yang lama dibuang LRU', async () => {
    const { streamer } = setup();
    await streamer.prime(168, 176);
    streamer.update(20, 20, -5, -5);
    expect(streamer.stats().built).toBe(10);
    for (let i = 0; i < 6; i++) streamer.update(20, 20, 0, 0);
    expect(streamer.loadedMeshes()).toEqual(expect.arrayContaining(['0:0', '0:1', '1:0', '1:1']));
    for (let i = 0; i < 8; i++) streamer.update(300, 300, 0, 0);
    await flush();
    for (let i = 0; i < 8; i++) streamer.update(300, 300, 0, 0);
    const s = streamer.stats();
    expect(streamer.loadedMeshes()).toEqual(expect.arrayContaining(['3:3', '3:4', '4:3', '4:4']));
    expect(s.meshes).toBeLessThanOrEqual(rule.keep);
    expect(s.dropped).toBeGreaterThan(0);
    expect(streamer.root.children).toHaveLength(s.meshes);
  });

  it('menyiapkan titik jauh: frame yang masih berpusat di posisi lama tidak membuang petak tujuan sebelum pemain tiba', async () => {
    const { stream, streamer } = setup(undefined, { ...rule, data: 36 });
    const [near, far] = [pulau(168, 176), buahbatuAt];
    await streamer.prime(...near);
    streamer.update(...near, 0, 0);
    await streamer.prime(...far);
    const ready = streamer.loadedMeshes();
    for (let i = 0; i < 10; i++) streamer.update(...near, 0, 0);
    await flush();
    const at = chunkAt(gridOf(stream.index.width, stream.index.height, stream.index.chunk), ...far);
    for (const c of ring(gridOf(stream.index.width, stream.index.height, stream.index.chunk), at, 1)) {
      expect(stream.loaded.has(keyOf(c)), keyOf(c)).toBe(true);
      expect(ready).toContain(keyOf(c));
      expect(streamer.loadedMeshes()).toContain(keyOf(c));
    }
    for (let i = 0; i < 3; i++) streamer.update(...far, 0, 0);
    expect(streamer.stats().meshes).toBeLessThanOrEqual(rule.keep);
    expect(streamer.stats().data).toBeLessThanOrEqual(36);
  });

  it('chunk baru dibangun setelah data semua tetangganya ada (tanpa sambungan bolong)', async () => {
    const { streamer, asked } = setup((cx, cz) =>
      cx === 3 && cz === 2 ? new Promise(() => undefined) : Promise.resolve(readChunk('bandung', cx, cz)),
    );
    streamer.update(168, 176, 0, 0);
    await flush();
    for (let i = 0; i < 12; i++) streamer.update(168, 176, 0, 0);
    expect(asked.filter((f) => f === '3-2')).toHaveLength(1);
    const built = streamer.loadedMeshes();
    expect(built).toContain('1:1');
    expect(built).not.toContain('2:2');
    expect(built).not.toContain('3:2');
    expect(streamer.stats().pending).toBe(1);
  });

  it('bangun asinkron (Web Worker): paling banyak "parallel" tugas sekaligus, prime menunggu semua selesai, hasil yang datang setelah dibuang langsung dilepas (P1B-22b1)', async () => {
    const { stream } = setup();
    const waiters: (() => void)[] = [];
    const disposed: string[] = [];
    let slow = false;
    const streamer = new ChunkStreamer(
      stream,
      {
        fetchChunk: (cx, cz) => Promise.resolve(readChunk('bandung', cx, cz)),
        build: (_area, cx, cz) => {
          const g = new Group();
          g.name = `chunk:${String(cx)}:${String(cz)}`;
          if (!slow) return Promise.resolve(g);
          return new Promise<Group>((resolve) =>
            waiters.push(() => {
              resolve(g);
            }),
          );
        },
        dispose: (g) => disposed.push(g.name),
        onData: () => undefined,
      },
      { ...rule, parallel: 2 },
    );
    await streamer.prime(168, 176);
    expect(streamer.loadedMeshes()).toHaveLength(9);
    expect(streamer.stats().building).toBe(0);
    slow = true;
    for (let i = 0; i < 6; i++) streamer.update(20, 20, 0, 0);
    await flush();
    for (let i = 0; i < 6; i++) streamer.update(20, 20, 0, 0);
    expect(streamer.stats().building).toBe(2);
    expect(waiters).toHaveLength(2);
    streamer.dispose();
    for (const w of waiters) w();
    await flush();
    expect(disposed.filter((n) => n.startsWith('chunk:'))).toHaveLength(9 + 2);
  });

  it('hasil worker yang datang belakangan tetap tunduk pada batas LRU (memori terbatas, P1B-22b1)', async () => {
    const { stream } = setup();
    const streamer = new ChunkStreamer(
      stream,
      {
        fetchChunk: (cx, cz) => Promise.resolve(readChunk('bandung', cx, cz)),
        build: (_area, cx, cz) => {
          const g = new Group();
          g.name = `chunk:${String(cx)}:${String(cz)}`;
          return new Promise<Group>((resolve) =>
            setTimeout(() => {
              resolve(g);
            }, 0),
          );
        },
        dispose: (g) => {
          g.removeFromParent();
        },
        onData: () => undefined,
      },
      { ...rule, parallel: 2 },
    );
    await streamer.prime(168, 176);
    for (const [x, z] of [
      [20, 20],
      [300, 300],
      [20, 300],
      [300, 20],
    ] as const) {
      for (let i = 0; i < 10; i++) {
        streamer.update(x, z, 0, 0);
        await flush();
      }
      expect(streamer.stats().meshes).toBeLessThanOrEqual(rule.keep);
    }
    await streamer.prime(300, 20);
    expect(streamer.stats().meshes).toBeLessThanOrEqual(rule.keep);
    expect(streamer.root.children).toHaveLength(streamer.stats().meshes);
  });
});
