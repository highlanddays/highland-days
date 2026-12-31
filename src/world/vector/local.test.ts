import { describe, expect, it } from 'vitest';
import bandung from '../../../scripts/world/areas/bandung.ts';
import { bandKey } from '../../../scripts/world/bandKey.ts';
import { shiftShape } from '../../../scripts/world/lib.ts';
import { KAWASAN, WORLD_VECTOR } from '../../config/world';
import {
  bakeBand,
  baseHeight,
  hillLift,
  inWater,
  joinBands,
  localAreas,
  logicGrid,
  paintAt,
  plateauLevel,
  riverFlow,
  shapesIn,
} from './bake';
import { edgeDistance, type Point } from './geometry';
import { riverHit, riverPath } from './river';
import { vectorAreaSchema, type RiverShape, type VectorShape } from './schema';
import { nearestSegment, segmentGrid } from './segments';

const whole = vectorAreaSchema.parse(bandung.toJSON());
const local = localAreas(whole);

const rng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const points = (() => {
  const r = rng(7);
  const size = WORLD_VECTOR.bucket;
  const out: Point[] = [];
  for (let i = 0; i < 2500; i++) out.push([r() * whole.width, r() * whole.height]);
  for (let i = 0; i < 500; i++) out.push([Math.round((r() * whole.width) / size) * size, r() * whole.height]);
  for (let i = 0; i < 500; i++) out.push([r() * whole.width, Math.round((r() * whole.height) / size) * size]);
  return out;
})();

describe('panggang cepat dengan indeks ruang (P1B-37b2a)', { timeout: 60_000 }, () => {
  it('hasil per titik sama persis dengan menilai semua bentuk', () => {
    for (const [x, z] of points) {
      const a = local(x, z);
      expect(paintAt(a, x, z)).toEqual(paintAt(whole, x, z));
      expect(baseHeight(a, x, z)).toBe(baseHeight(whole, x, z));
      expect(hillLift(a, x, z)).toBe(hillLift(whole, x, z));
      expect(plateauLevel(a, x, z)).toBe(plateauLevel(whole, x, z));
      expect(inWater(a, x, z)).toBe(inWater(whole, x, z));
      expect(riverFlow(a, x, z)).toEqual(riverFlow(whole, x, z));
    }
  });

  it('grid logika sama persis dengan menilai semua bentuk', () => {
    const crop = { ...whole, width: 160, height: 160 };
    expect(logicGrid(crop)).toEqual(logicGrid(crop, () => crop));
  }, 60_000);

  it('dipanggang per pita baris lalu disambung = dipanggang sekaligus, urutan pita bebas (npm run world paralel)', () => {
    const [ox, oz] = [KAWASAN.lembang.x - 24, KAWASAN.lembang.z - 24];
    const crop = {
      ...whole,
      width: 96,
      height: 96,
      shapes: whole.shapes.filter((s) => s.kind !== 'coast').map((s) => shiftShape(s, -ox, -oz)),
    };
    const parts = [bakeBand(crop, 64, 96), bakeBand(crop, 0, 32), bakeBand(crop, 32, 64)];
    const once = bakeBand(crop);
    expect(new Set(once.levels).size).toBeGreaterThan(1);
    expect(once.cliff.includes(1)).toBe(true);
    expect(joinBands(crop, parts)).toEqual(once);
    const narrow = [0, 32, 64].map((z0) => bakeBand({ ...crop, shapes: shapesIn(crop, z0, z0 + 32) }, z0, z0 + 32));
    expect(joinBands(crop, narrow)).toEqual(once);
  }, 60_000);

  it('kunci cache pita hanya berubah kalau bentuk yang menyentuh pita itu (atau aturannya) berubah', () => {
    const key = (area: typeof whole, z0: number, rules = 'aturan') => bandKey(rules, area, shapesIn(area, z0, z0 + 64), z0);
    const moved = {
      ...whole,
      shapes: [...whole.shapes, { kind: 'hill' as const, x: 1264, z: 400, rx: 20, rz: 20, height: 2 }],
    };
    expect(shapesIn(whole, 1024, 1088).length).toBeLessThan(whole.shapes.length);
    expect(key(moved, 384)).not.toBe(key(whole, 384));
    expect(key(moved, 1024)).toBe(key(whole, 1024));
    expect(key(whole, 384)).not.toBe(key(whole, 448));
    expect(key(whole, 384, 'aturan lain')).not.toBe(key(whole, 384));
  });

  it('kotak jauh dari bentuk apa pun hanya menilai sedikit bentuk', () => {
    const counts = points.map(([x, z]) => local(x, z).shapes.length);
    const mean = counts.reduce((s, n) => s + n, 0) / counts.length;
    expect(Math.max(...counts)).toBeLessThan(whole.shapes.length);
    expect(mean).toBeLessThan(whole.shapes.length / 4);
  });

  it('pencarian segmen terdekat lewat grid = cari satu per satu (seri ambil nomor terkecil), dengan batas jarak tetap tepat', () => {
    const r = rng(3);
    const segs = Array.from({ length: 400 }, () => {
      const x = r() * 200;
      const z = r() * 120;
      return [x, z, x + (r() - 0.5) * 9, z + (r() - 0.5) * 9] as [number, number, number, number];
    });
    segs.push([...(segs[17] ?? [0, 0, 0, 0])]);
    const g = segmentGrid(segs.length, (j) => segs[j] ?? [0, 0, 0, 0], 4);
    for (let i = 0; i < 800; i++) {
      const x = r() * 260 - 30;
      const z = r() * 180 - 30;
      const dist = (j: number) => {
        const [ax, az, bx, bz] = segs[j] ?? [0, 0, 0, 0];
        const dx = bx - ax;
        const dz = bz - az;
        const len = dx * dx + dz * dz;
        const t = len > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len)) : 0;
        return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
      };
      let best = Infinity;
      let at = -1;
      segs.forEach((_, j) => {
        if (dist(j) < best) {
          best = dist(j);
          at = j;
        }
      });
      expect(nearestSegment(g, x, z, dist)).toEqual({ j: at, d: best });
      expect(nearestSegment(g, x, z, dist, 6).d).toBe(Math.min(best, 6));
    }
  });

  it('jarak tepi poligon besar & titik sungai panjang sama dengan cara lama', () => {
    const coast = whole.shapes.find((s): s is Extract<VectorShape, { kind: 'coast' }> => s.kind === 'coast');
    const rivers = whole.shapes.filter((s): s is RiverShape => s.kind === 'river');
    const river = rivers.sort((a, b) => b.points.length - a.points.length)[0];
    if (!coast || !river) throw new Error('peta uji wajib punya pantai & sungai');
    const path = riverPath(river);
    const reference = (x: number, z: number, reach: number) => {
      const { box } = path;
      if (x < box.x0 - reach || x > box.x1 + reach || z < box.z0 - reach || z > box.z1 + reach) return null;
      let best = Infinity;
      let seg = 0;
      let along = 0;
      for (let j = 0; j < path.x.length - 1; j++) {
        const ax = path.x[j] ?? 0;
        const az = path.z[j] ?? 0;
        const dx = (path.x[j + 1] ?? 0) - ax;
        const dz = (path.z[j + 1] ?? 0) - az;
        const len = dx * dx + dz * dz;
        const t = len > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len)) : 0;
        const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
        if (d < best) {
          best = d;
          seg = j;
          along = t;
        }
      }
      const lerp = (v: number[]) => (v[seg] ?? 0) + ((v[seg + 1] ?? v[seg] ?? 0) - (v[seg] ?? 0)) * along;
      const dx = (path.x[seg + 1] ?? 0) - (path.x[seg] ?? 0);
      const dz = (path.z[seg + 1] ?? 0) - (path.z[seg] ?? 0);
      const len = Math.hypot(dx, dz) || 1;
      const half = lerp(path.half);
      return { inside: half - best, half, depth: lerp(path.depth), dx: dx / len, dz: dz / len };
    };
    expect(path.x.length).toBeGreaterThan(WORLD_VECTOR.river.indexFrom * 4);
    for (const [x, z] of points.slice(0, 1500)) {
      let edge = Infinity;
      coast.points.forEach((a, i) => {
        const b = coast.points[(i + 1) % coast.points.length] ?? a;
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = dx * dx + dz * dz;
        const t = len > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / len)) : 0;
        edge = Math.min(edge, Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t)));
      });
      expect(edgeDistance(coast.points, x, z, true)).toBe(edge);
      expect(edgeDistance(coast.points, x, z, true, WORLD_VECTOR.coast.reach)).toBe(Math.min(edge, WORLD_VECTOR.coast.reach));
      const hit = riverHit(path, x, z, 40);
      const old = reference(x, z, 40);
      if (old === null) expect(hit).toBeNull();
      else expect(hit).toMatchObject(old);
    }
  });
});
