import { describe, expect, it } from 'vitest';
import { WATER, WORLD_VECTOR } from '../../config/world';
import { regionWater, waterBodies } from '../../systems/audio/logic';
import { readChunk, readWorld } from '../../../tests/world-files';
import { deepAt, deepWater, tileIndex } from '../map/logic';
import { buildWater } from '../map/terrain';
import { applyChunk, openStream } from '../vector/load';
import { cornerFlow, flowAt, flowField, smoothFlow } from '../water/flow';
import { chunkRegion } from './chunkData';
import { kindAt, terrainList } from '../map/tiles';

const same = (a: { x: number; z: number }, b: { x: number; z: number }) => a.x === b.x && a.z === b.z;

function bandung() {
  const { stream } = openStream(readWorld('bandung.json'));
  if (!stream) throw new Error('indeks Bandung tidak terbaca');
  for (const { cx, cz } of stream.index.chunks) applyChunk(stream, readChunk(stream.index.id, cx, cz));
  return stream;
}

describe('hitungan per chunk, bukan sepeta (P1B-37a2b)', { timeout: 120_000 }, () => {
  const stream = bandung();
  const area = stream.area;
  const size = stream.index.chunk;
  const full = flowField(area);

  it('medan arus per chunk sama dengan medan arus sepeta di dalam chunk itu, dan ukurannya sebatas chunk + tepi', () => {
    let watery = 0;
    let wrong = 0;
    for (const { cx, cz } of stream.index.chunks) {
      const region = chunkRegion(cx, cz, size);
      const local = flowField(area, {}, region);
      expect(local.x.length).toBeLessThanOrEqual((size + 2 * WATER.flow.margin) ** 2);
      let moving = false;
      for (let y = region.y0; y < region.y1; y++)
        for (let x = region.x0; x < region.x1; x++) {
          const f = flowAt(full, x + 0.5, y + 0.5);
          moving ||= f.x !== 0 || f.z !== 0;
          if (!same(flowAt(local, x + 0.5, y + 0.5), f)) wrong++;
          if (x > region.x0 && y > region.y0 && !same(cornerFlow(local, x, y, x, y), cornerFlow(full, x, y, x, y))) wrong++;
          if (!same(smoothFlow(local, x + 0.3, y + 0.7), smoothFlow(full, x + 0.3, y + 0.7))) wrong++;
        }
      if (!moving) continue;
      const water = buildWater(area, 0, local, region);
      expect(water).toEqual(buildWater(area, 0, full, region));
      if (water.indices.length > 0) watery++;
    }
    expect(wrong).toBe(0);
    expect(watery).toBeGreaterThanOrEqual(5);
  });

  it('zona suara air per chunk menutup semua petak air: laut dari data laut, sungai dari arus, sisanya air diam', () => {
    const tiles = { flowing: 0, still: 0, sea: 0 };
    const seen = new Uint8Array(area.width * area.height);
    const wrong: string[] = [];
    for (const { cx, cz } of stream.index.chunks) {
      const r = regionWater(area, chunkRegion(cx, cz, size));
      for (const key of ['flowing', 'still', 'sea'] as const)
        for (const b of r[key]) {
          if (b.h !== 1) wrong.push(`tinggi ${String(b.h)}`);
          for (let x = b.x; x < b.x + b.w; x++) {
            const i = tileIndex(area, x, b.y);
            if (kindAt(area.terrain, i) !== 'water') wrong.push(`${String(x)},${String(b.y)} bukan air`);
            if (seen[i] !== 0) wrong.push(`${String(x)},${String(b.y)} ganda`);
            seen[i] = 1;
            tiles[key]++;
            if ((area.sea?.[i] ?? 0) > 0 !== (key === 'sea')) wrong.push(`${String(x)},${String(b.y)} salah jenis`);
          }
        }
    }
    expect(wrong.slice(0, 10)).toEqual([]);
    expect(seen.reduce((n, v) => n + v, 0)).toBe(terrainList(area.terrain).filter((t) => t === 'water').length);
    expect(tiles.sea).toBeGreaterThan(1000);
    expect(tiles.flowing).toBeGreaterThan(100);
    const old = waterBodies(area, []);
    expect(tiles.flowing + tiles.sea).toBeGreaterThan(old.flowing.length * 0.9);
  });

  it('air dalam dihitung per blok saat ditanya dan sama dengan hitungan sepeta', () => {
    const all = deepWater(area);
    for (let i = 0; i < all.length; i += 7) expect(deepAt(area, i)).toBe(all[i] === 1);
  });

  it('dunia 2,24 km: hitungan per chunk tetap cepat, tidak ikut membesar dengan luas peta', () => {
    const side = 35;
    const W = side * WORLD_VECTOR.chunk;
    const terrain: string[] = Array.from({ length: W * W }, (_, i) => (i % W === W >> 1 ? 'water' : 'grass'));
    const flow = new Int8Array(W * W * 2);
    for (let y = 0; y < W; y++) flow[(y * W + (W >> 1)) * 2 + 1] = 32;
    const big = { width: W, height: W, terrain, heights: new Array<number>(W * W).fill(0), objects: [], flow };
    const region = chunkRegion(side >> 1, side >> 1, WORLD_VECTOR.chunk);
    const t0 = performance.now();
    for (let k = 0; k < 20; k++) {
      const field = flowField(big, {}, region);
      expect(field.cols * field.rows).toBeLessThanOrEqual((WORLD_VECTOR.chunk + 2 * WATER.flow.margin) ** 2);
      const zones = regionWater(big, region);
      expect(zones.flowing).toHaveLength(WORLD_VECTOR.chunk);
    }
    expect((performance.now() - t0) / 20).toBeLessThan(25);
  });
});
