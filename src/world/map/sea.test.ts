import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readChunk } from '../../../tests/world-files';
import { PLAYER } from '../../config/balance';
import { WATER, WORLD_VECTOR } from '../../config/world';
import { nearSea, scatterLilies, scatterReeds } from '../nature/decor';
import { bakeVector } from '../vector/bake';
import { applyChunk, openStream, readBaked } from '../vector/load';
import { chunkFile } from '../vector/stream';
import { beyondSea, bodyBlocked, isBlocked, seaAt, walkLevel, type AreaData } from './logic';
import { buildHorizon, buildWater } from './terrain';

const source = {
  id: 'uji_laut',
  width: 64,
  height: 48,
  settings: {},
  shapes: [
    {
      kind: 'coast',
      points: [
        [20, 14],
        [44, 14],
        [44, 34],
        [20, 34],
      ],
    },
    {
      kind: 'pond',
      points: [
        [27, 20],
        [35, 20],
        [35, 28],
        [27, 28],
      ],
    },
  ],
  objects: [{ kind: 'spawn', x: 22, y: 30, props: { id: 'start' } }],
};

const small = (): AreaData => {
  const { baked, issues } = bakeVector(source);
  expect(issues).toEqual([]);
  const area = readBaked(baked).area;
  if (!area) throw new Error('area kosong');
  return area;
};

const island = (): AreaData => {
  const dir = join(process.cwd(), 'public/assets/world');
  const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const { stream } = openStream(read('bandung.json'));
  if (!stream) throw new Error('indeks pulau tidak terbaca');
  for (const c of stream.index.chunks) applyChunk(stream, readChunk(chunkFile('bandung', c.cx, c.cz)));
  return stream.area;
};

describe('laut sebagai batas dunia (P1B-09c1)', { timeout: 60_000 }, () => {
  it('berenang boleh sampai batas laut, lebih jauh dari itu tertahan; di darat tidak ada tembok', () => {
    const area = small();
    const { limit } = WORLD_VECTOR.coast;
    const z = 24.5;
    const near = 20 - (limit - 2);
    const far = 20 - (limit + 2);
    expect(seaAt(area, near, z)).toBeLessThanOrEqual(limit);
    expect(seaAt(area, far, z)).toBeGreaterThan(limit);
    expect(beyondSea(area, far, z)).toBe(true);
    expect(bodyBlocked(area, near, z, walkLevel(area, near, z), PLAYER)).toBe(false);
    expect(bodyBlocked(area, far, z, walkLevel(area, near, z), PLAYER)).toBe(true);
    expect(seaAt(area, 31, 24)).toBe(0);
    for (let x = 21; x < 44; x += 0.5) expect(beyondSea(area, x, 16)).toBe(false);
  });

  it('pulau Bandung: batas laut selalu tercapai sebelum tepi peta, jadi tepi peta tidak pernah jadi tembok', () => {
    const area = island();
    const { limit } = WORLD_VECTOR.coast;
    let edge = Infinity;
    for (let i = 0; i < area.width; i++)
      for (const [x, y] of [
        [i, 0],
        [i, area.height - 1],
        [0, i],
        [area.width - 1, i],
      ] as const)
        edge = Math.min(edge, seaAt(area, x + 0.5, y + 0.5));
    expect(edge).toBeGreaterThan(limit + PLAYER.radius + 1);
  });

  it('pulau Bandung: tanpa teratai di laut & tanpa alang-alang di pantai laut, tapi tetap ada di danau', () => {
    const area = island();
    const blocked = (x: number, z: number) => isBlocked(area, x, z);
    const reeds = scatterReeds(area, blocked);
    const lilies = scatterLilies(area, () => false);
    expect(reeds.length).toBeGreaterThan(0);
    expect(lilies.length).toBeGreaterThan(0);
    expect(lilies.filter((l) => seaAt(area, l.x, l.z) > 0)).toEqual([]);
    expect(reeds.filter((r) => nearSea(area, r.x, r.z, 1))).toEqual([]);
  });
});

describe('ombak pantai & cakrawala laut (P1B-09c1)', () => {
  it('air laut ditandai untuk ombak pantai, air kolam tidak', () => {
    const area = small();
    const water = buildWater(area);
    const marks = new Map<string, number>();
    for (let v = 0; v < water.seas.length; v++)
      marks.set(
        `${String(Math.floor(water.positions[v * 3] ?? 0))}:${String(Math.floor(water.positions[v * 3 + 2] ?? 0))}`,
        water.seas[v] ?? -1,
      );
    expect(water.seas.length).toBe(water.depths.length);
    expect(marks.get('5:24')).toBe(1);
    expect(marks.get('31:24')).toBe(0);
  });

  it('cakrawala: bidang air dalam mengelilingi peta sampai jauh, berlubang tepat seukuran peta', () => {
    const area = { width: 320, height: 320 };
    const rules = WATER.look.sea;
    const h = buildHorizon(area);
    const xs: number[] = [];
    const zs: number[] = [];
    for (let v = 0; v < h.positions.length; v += 3) {
      xs.push(h.positions[v] ?? 0);
      zs.push(h.positions[v + 2] ?? 0);
      expect(h.positions[v + 1]).toBe(WATER.surface);
    }
    expect(Math.min(...xs)).toBe(-rules.horizon);
    expect(Math.max(...zs)).toBe(area.height + rules.horizon);
    expect(h.depths.every((d) => d === rules.depth)).toBe(true);
    expect(h.indices.length).toBeGreaterThan(0);
    for (let t = 0; t < h.indices.length; t += 3) {
      const corners = [h.indices[t], h.indices[t + 1], h.indices[t + 2]].map((i) => i ?? 0);
      const cx = corners.reduce((s, i) => s + (xs[i] ?? 0), 0) / 3;
      const cz = corners.reduce((s, i) => s + (zs[i] ?? 0), 0) / 3;
      expect(cx > 0 && cx < area.width && cz > 0 && cz < area.height).toBe(false);
    }
  });
});
