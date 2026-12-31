import { describe, expect, it } from 'vitest';
import { WATER, WORLD_VECTOR } from '../src/config/world.ts';
import { VectorBuilder } from '../scripts/world/lib.ts';
import { drawStream, groundOf, planStream, type Course } from '../scripts/world/sungai.ts';
import { heightAt } from '../src/world/map/height.ts';
import { steepQuads } from '../src/world/map/terrain.ts';
import { kindAt } from '../src/world/map/tiles.ts';
import { bakeVector } from '../src/world/vector/bake.ts';
import { readBaked } from '../src/world/vector/load.ts';
import { riverPath } from '../src/world/vector/river.ts';
import { waterfallOf } from '../src/world/water/logic.ts';

const COURSE: Course = [
  [40, 18, 2.4, 0.5],
  [44, 34, 2.4, 0.5],
  [58, 48, 2.6, 0.5],
  [62, 64, 2.8, 0.55],
  [50, 80, 3, 0.6],
  [54, 100, 3.2, 0.6],
];

const hillside = () =>
  new VectorBuilder('uji', 112, 112)
    .shape({
      kind: 'plateau',
      points: [
        [-20, -40],
        [130, -40],
        [130, 14],
        [-20, 14],
      ],
      height: 24,
      edge: 'slope',
      width: 84,
    })
    .shape({
      kind: 'pond',
      points: [
        [36, 13],
        [44, 13],
        [44, 20],
        [36, 20],
      ],
      spring: true,
    })
    .shape({
      kind: 'pond',
      points: [
        [46, 97],
        [62, 97],
        [62, 109],
        [46, 109],
      ],
    })
    .object('spawn', 4, 4, { id: 'start' });

const m = hillside();
const ground = groundOf(m);
const stream = drawStream(m, planStream(COURSE, ground, { end: 0 }), 'grass', 0.3, 5);
const { baked, issues } = bakeVector(m.toJSON());
const { area } = readBaked(baked ?? {});
const path = riverPath({ kind: 'river', points: stream.points });
const levelAt = (x: number, z: number) => area?.heights[Math.floor(z) * area.width + Math.floor(x)] ?? NaN;
const tileAt = (x: number, z: number) => area && kindAt(area.terrain, Math.floor(z) * area.width + Math.floor(x));

describe('sungai menurun dari garis & medan (P1B-37b4a)', () => {
  it('diterima panggangan: hulu dari mata air, hilir ke kolam, tiap undakan lewat tebing', () => {
    expect(issues).toEqual([]);
    expect(stream.drops.length).toBeGreaterThan(5);
  });

  it('air tidak pernah naik ke hilir & turun tepat di jeram yang direncanakan', () => {
    const levels = path.x.map((x, k) => levelAt(x, path.z[k] ?? 0));
    levels.forEach((l, k) => {
      if (k > 0) expect(l).toBeLessThanOrEqual(levels[k - 1] ?? 0);
    });
    const steps = levels.filter((l, k) => k > 0 && l !== levels[k - 1]).length;
    expect(steps).toBe(stream.drops.length);
    for (const d of stream.drops) expect(d.top).toBeGreaterThan(d.bottom);
  });

  it('permukaan air tiap undakan rata selebar sungai, tanpa petak kering di tengah', () => {
    path.x.forEach((x, k) => {
      if (k % 8 !== 0) return;
      const z = path.z[k] ?? 0;
      expect(tileAt(x, z)).toBe('water');
      expect(stream.levels).toContain(levelAt(x, z));
    });
  });

  it('tiap jeram jadi air terjun yang jatuh ke air di bawahnya', () => {
    const falls = (area?.objects ?? []).filter((o) => o.kind === 'waterfall');
    expect(falls).toHaveLength(stream.drops.length);
    falls.forEach((o) => {
      expect(area && waterfallOf(area, o)).not.toBeNull();
    });
  });

  it('air tidak menggantung: tepi sungai tidak lebih rendah dari muka air', () => {
    if (!area?.field) throw new Error('medan');
    const { field } = area;
    const half = 0.5;
    for (let k = 8; k < path.x.length - 8; k += 4) {
      const [x, z] = [path.x[k] ?? 0, path.z[k] ?? 0];
      if (z < 22 || z > 95 || stream.drops.some((d) => Math.hypot(d.x - x, d.z - z) < 3)) continue;
      const dx = (path.x[k + 2] ?? 0) - (path.x[k - 2] ?? 0);
      const dz = (path.z[k + 2] ?? 0) - (path.z[k - 2] ?? 0);
      const len = Math.hypot(dx, dz);
      const off = (path.half[k] ?? 0) + half;
      for (const o of [-off, off])
        expect(heightAt(field, x - (dz / len) * o, z + (dx / len) * o)).toBeGreaterThan(levelAt(x, z) + WATER.surface);
    }
  });

  it('lereng lembah muat anggaran segitiga tiap petak & sungai bisa diseberangi di setiap undakan', () => {
    if (!area?.field) throw new Error('medan');
    const { field } = area;
    const per = WORLD_VECTOR.chunk / field.cell;
    const steep = new Map<string, number>();
    steepQuads(field).forEach((s, i) => {
      const key = `${String(Math.floor((i % field.cols) / per))},${String(Math.floor(i / field.cols / per))}`;
      steep.set(key, (steep.get(key) ?? 0) + s);
    });
    for (const [, count] of steep) expect(count).toBeLessThan(420);
    const cuts = [
      0,
      ...stream.drops.map((d) => path.x.findIndex((x, k) => Math.hypot(x - d.x, (path.z[k] ?? 0) - d.z) < 0.01)),
      path.x.length - 1,
    ];
    cuts.slice(1).forEach((to, n) => {
      const from = cuts[n] ?? 0;
      let open = 0;
      for (let k = from; k < to; k++) {
        const [x, z] = [path.x[k] ?? 0, path.z[k] ?? 0];
        const dx = (path.x[k + 1] ?? 0) - x;
        const dz = (path.z[k + 1] ?? 0) - z;
        const len = Math.hypot(dx, dz) || 1;
        const h = (o: number) => heightAt(field, x - (dz / len) * o, z + (dx / len) * o);
        let worst = 0;
        for (let o = -6; o < 6; o += 0.5) worst = Math.max(worst, Math.abs(h(o + 0.5) - h(o)) / 0.5);
        if (worst < 1.2) open++;
      }
      expect(open).toBeGreaterThan(3);
    });
  });

  it('rencana tetap sama tiap kali dibuat & tidak turun di bawah level tujuan', () => {
    expect(planStream(COURSE, ground, { end: 0 })).toEqual(planStream(COURSE, ground, { end: 0 }));
    const high = planStream(COURSE, ground, { end: 12 });
    expect(high.levels.at(-1)).toBe(12);
    expect(planStream(COURSE, () => 5).drops).toEqual([]);
  });
});
