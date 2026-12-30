import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readChunk } from '../../../tests/world-files';
import { PLAYER } from '../../config/balance';
import { DARATAN, LILIES, WATER, WORLD_VECTOR } from '../../config/world';
import { DETAIL_ZONES } from '../../../tests/places';
import { nearSea, scatterLilies, scatterReeds, type Region } from '../nature/decor';
import { flowField } from '../water/flow';
import { bakeVector } from '../vector/bake';
import { applyChunk, openStream, readBaked } from '../vector/load';
import { beyondSea, bodyBlocked, elevation, isBlocked, seaAt, walkLevel, type AreaData } from './logic';
import { buildHorizon, buildWater, horizonInSight } from './terrain';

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
  for (const c of stream.index.chunks) applyChunk(stream, readChunk('bandung', c.cx, c.cz));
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

  it('Bandung: tepi selatan di laut lepas (batas laut tercapai dulu), tepi utara/barat/timur di puncak pegunungan batas (P1B-37b2b2b1)', () => {
    const area = island();
    const { limit } = WORLD_VECTOR.coast;
    let south = Infinity;
    let ridge = Infinity;
    for (let i = 0; i < area.width; i++) {
      south = Math.min(south, seaAt(area, i + 0.5, area.height - 0.5));
      ridge = Math.min(ridge, elevation(area, i + 0.5, 0.5));
      if (i < DARATAN.crest.until) ridge = Math.min(ridge, elevation(area, 0.5, i + 0.5), elevation(area, area.width - 0.5, i + 0.5));
    }
    expect(south).toBeGreaterThan(limit + PLAYER.radius + 1);
    expect(ridge).toBeGreaterThan(DARATAN.crest.height - 1);
  });

  it('pulau Bandung: tanpa teratai di laut & tanpa alang-alang di pantai laut, tapi tetap ada di danau', () => {
    const area = island();
    const blocked = (x: number, z: number) => isBlocked(area, x, z);
    const zones = (DETAIL_ZONES.bandung ?? []).map((b): Region => ({ x0: b.x0, z0: b.y0, x1: b.x1, z1: Math.min(area.height, b.y1) }));
    const reeds = zones.flatMap((land) => scatterReeds(area, blocked, undefined, land));
    const lilies = zones.flatMap((land) =>
      scatterLilies(area, () => false, LILIES, flowField(area, {}, { x0: land.x0, y0: land.z0, x1: land.x1, y1: land.z1 }), land),
    );
    expect(reeds.length).toBeGreaterThan(0);
    expect(lilies.length).toBeGreaterThan(0);
    expect(lilies.filter((l) => seaAt(area, l.x, l.z) > 0)).toEqual([]);
    expect(reeds.filter((r) => nearSea(area, r.x, r.z, 1))).toEqual([]);
  });
});

describe('ombak pantai & cakrawala laut (P1B-09c1)', { timeout: 60_000 }, () => {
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

  it('air laut lepas di chunk digabung per baris, tepi pantai tetap rinci (P1B-37b2b2a)', () => {
    const area = island();
    const open = { x0: 640, y0: 2112, x1: 704, y1: 2176 };
    const sea = buildWater(area, 0, flowField(area, {}, open), open);
    expect(sea.indices.length / 6).toBe(64);
    expect(new Set(sea.depths).size).toBe(1);
    expect(sea.seas.every((s) => s === 1)).toBe(true);
    const coast = { x0: 640, y0: 1856, x1: 704, y1: 1920 };
    const near = buildWater(area, 0, flowField(area, {}, coast), coast);
    for (let q = 0; q < near.indices.length; q += 6) {
      const xs = near.indices.slice(q, q + 6).map((i) => near.positions[i * 3] ?? 0);
      const zs = near.indices.slice(q, q + 6).map((i) => near.positions[i * 3 + 2] ?? 0);
      const wide = Math.max(...xs) - Math.min(...xs) > 1;
      if (!wide) continue;
      for (let x = Math.min(...xs); x < Math.max(...xs); x++)
        expect(seaAt(area, x, Math.min(...zs))).toBeGreaterThanOrEqual(WORLD_VECTOR.coast.reach);
    }
    expect(near.indices.length / 3).toBeGreaterThan(sea.indices.length / 3);
  });

  it('cakrawala hanya digambar kalau tepi peta masih dalam jarak pandang (P1B-37b2b2b2a)', () => {
    const world = { width: 2240, height: 2240 };
    expect(horizonInSight(world, 1079, 830, 460)).toBe(false);
    expect(horizonInSight(world, 1050, 1880, 460)).toBe(true);
    expect(horizonInSight(world, 1050, 1880, 120)).toBe(false);
    expect(horizonInSight(world, 1050, 2300, 120)).toBe(true);
    expect(horizonInSight({ width: 320, height: 320 }, 160, 160, 120)).toBe(true);
  });

  it('cakrawala dunia 2,24 km di bawah 12 ribu segitiga (P1B-37b2b2a)', () => {
    const big = buildHorizon({ width: 2240, height: 2240 }).indices.length;
    expect(big / 3).toBeLessThan(12_000);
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
