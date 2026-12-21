import { Box3, Mesh, type Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { fightingPairs, solidBoxes, stubCanvas } from '../../../tests/support/faces';
import { KOS, VEHICLES } from '../../config/world';
import { kos } from './kos';
import { kosBlocks, kosSize, levelY, stairLayout, type KosSpec } from './kos-plan';
import { kosLifePlan } from './kos-life-plan';

const VARIANTS: Partial<KosSpec>[] = KOS.roofs.flatMap((roof) =>
  KOS.floors.flatMap((floors) =>
    [false, true].map((mirror) => ({ roof, floors, mirror, rooms: 3 + floors - 2 + Number(mirror), seed: floors * 7 })),
  ),
);

const holders = (root: Object3D, name: string): number => {
  let n = 0;
  root.traverse((o) => {
    if (o.name === name) n++;
  });
  return n;
};

const named = (root: Object3D, name: string): Box3[] => {
  root.updateMatrixWorld(true);
  const out: Box3[] = [];
  root.traverse((n) => {
    if (n instanceof Mesh && n.name === name) out.push(new Box3().setFromObject(n));
  });
  return out;
};

describe('denah kos (P1B-25b2b)', () => {
  it.each(VARIANTS)('tangga putar balik menyambung tanah sampai lantai teratas: %j', (v) => {
    const spec = { rooms: v.rooms ?? 4, floors: v.floors ?? 2, mirror: v.mirror ?? false };
    const lay = stairLayout(spec);
    expect(lay.flights).toHaveLength((spec.floors - 1) * 2);
    expect(lay.flights[0]?.y0).toBe(0);
    expect(lay.flights.at(-1)?.y1).toBeCloseTo(levelY(spec.floors - 1));
    for (const [i, f] of lay.flights.entries()) {
      if (i > 0) expect(f.y0).toBeCloseTo(lay.flights[i - 1]?.y1 ?? -1);
      expect(Math.abs((f.y1 - f.y0) / f.steps - KOS.stair.rise)).toBeLessThan(0.03);
      expect(f.lane).toBe(i % 2 === 0 ? 'dalam' : 'luar');
    }
    const { W, D } = kosSize(spec);
    expect(lay.back.z0).toBeGreaterThanOrEqual(-D / 2);
    const [, zone] = kosBlocks(spec);
    expect(Math.abs(zone?.x ?? 0) - (zone?.w ?? 0) / 2).toBeCloseTo(W / 2);
  });
});

describe('model kos (P1B-25b2b)', () => {
  beforeAll(stubCanvas);

  it.each(VARIANTS)('tanpa z-fighting: %j', (v) => {
    expect(fightingPairs(solidBoxes(kos(v)))).toEqual([]);
  });

  it.each(KOS.floors)('%i lantai: pintu tiap kamar, selasar berpagar di lantai atas, anak tangga menapak tanah', (floors) => {
    const spec = { rooms: 4, floors, seed: 3, mirror: false };
    const root = kos(spec);
    let doors = 0;
    root.traverse((n) => {
      if (n.name === 'pintu-kamar') doors++;
    });
    expect(doors).toBe(4 * floors);
    expect(named(root, 'selasar')).toHaveLength(floors - 1);
    const rails = named(root, 'pagar-besi');
    for (let f = 1; f < floors; f++) expect(rails.some((r) => Math.abs(r.max.y - levelY(f) - KOS.rail.h) < 0.05)).toBe(true);
    const flights = stairLayout(spec).flights;
    expect(named(root, 'anak-tangga')).toHaveLength(flights.reduce((n, f) => n + f.steps - 1, 0));
    expect(Math.min(...named(root, 'ibu-tangga').map((b) => b.min.y))).toBeLessThan(0.05);
    expect(named(root, 'bordes')).toHaveLength(flights.length);
    expect(named(root, 'ibu-tangga')).toHaveLength(flights.length);
  });

  it('atap datar ber-toren air, atap genteng berbubungan', () => {
    const flat = kos({ roof: 'datar' });
    expect(holders(flat, 'toren')).toBe(1);
    expect(named(flat, 'roof-cap')).toHaveLength(0);
    const tiled = kos({ roof: 'genteng' });
    expect(holders(tiled, 'toren')).toBe(0);
    expect(named(tiled, 'roof-cap')).toHaveLength(1);
    expect(named(tiled, 'genteng')).toHaveLength(2);
  });

  it('seed menentukan AC & jemuran secara tetap, dan berbeda antar seed', () => {
    const count = (seed: number) => {
      const root = kos({ rooms: 5, floors: 3, seed });
      return [named(root, 'ac').length, named(root, 'jemuran').length];
    };
    expect(count(11)).toEqual(count(11));
    expect(new Set([1, 2, 3, 4, 5].map((s) => count(s).join(':'))).size).toBeGreaterThan(1);
  });

  it.each(KOS.floors)('%i lantai: tiap kamar punya pipa kabel & sorot lampu teras, plint tanpa memotong pintu (P1B-32a)', (floors) => {
    const rooms = 4;
    const root = kos({ rooms, floors, seed: 5 });
    expect(named(root, 'cahaya-teras')).toHaveLength(rooms * floors);
    expect(named(root, 'plint')).toHaveLength(rooms * floors * 2);
    expect(named(root, 'pipa-kabel').length).toBe(rooms * floors + floors);
  });

  it('papan Terima Kos hanya bila diisi; atap datar ber-pipa talang, atap genteng bertalang depan-belakang (P1B-32a)', () => {
    expect(named(kos({ sign: '' }), 'papan-kos')).toHaveLength(0);
    expect(named(kos({ sign: 'Terima Kos Putri' }), 'papan-kos')).toHaveLength(1);
    const flat = kos({ roof: 'datar' });
    expect(named(flat, 'pipa-talang')).toHaveLength(1);
    expect(named(flat, 'talang')).toHaveLength(0);
    const tiled = kos({ roof: 'genteng' });
    expect(named(tiled, 'talang')).toHaveLength(2);
    expect(named(tiled, 'pipa-talang')).toHaveLength(1);
    expect(Math.min(...named(tiled, 'pipa-talang').map((b) => b.min.y))).toBeLessThan(0.15);
  });

  it('tanpa aset termuat (tes unit) kos tetap utuh: gorden & keset kode tetap ada (P1B-32a)', () => {
    const root = kos({ rooms: 6, floors: 3, seed: 9 });
    for (const name of ['gorden', 'keset']) expect(named(root, name).length).toBeGreaterThan(0);
  });
});

describe('rencana detail hidup kos dengan aset 3D (P1B-32a)', () => {
  it('tiap kamar di tiap lantai: meteran & lampu dinding menempel dinding depan', () => {
    const spec = { rooms: 5, floors: 3, seed: 4 };
    const { slots } = kosLifePlan(spec);
    const { front } = kosSize(spec);
    for (const item of ['meter', 'lamp'] as const) {
      const hits = slots.filter((s) => s.item === item);
      expect(hits).toHaveLength(15);
      for (const s of hits) {
        expect(s.wall).toBe(true);
        expect(s.z).toBeCloseTo(front);
      }
    }
  });

  it('motor hanya di teras lantai dasar, di dalam selasar, tidak bertabrakan dengan kursi', () => {
    const { D, front } = kosSize({ rooms: 6 });
    for (let seed = 1; seed <= 20; seed++) {
      const { slots } = kosLifePlan({ rooms: 6, floors: 3, seed });
      for (const s of slots.filter((x) => x.item === 'motor')) {
        expect(s.floor).toBe(0);
        expect(s.z).toBeGreaterThan(front + 0.3);
        expect(s.z).toBeLessThan(D / 2 - 0.3);
        expect(slots.some((x) => x.item === 'chair' && x.floor === 0 && x.room === s.room)).toBe(false);
      }
    }
  });

  it('motor khas Indonesia: matic mayoritas, Vespa jarang; tetap per seed', () => {
    const counts: Record<string, number> = {};
    for (let seed = 1; seed <= 400; seed++)
      for (const s of kosLifePlan({ rooms: 6, floors: 2, seed }).slots)
        if (s.vehicle) counts[VEHICLES[s.vehicle].kind] = (counts[VEHICLES[s.vehicle].kind] ?? 0) + 1;
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    expect((counts.matic ?? 0) / total).toBeGreaterThan(0.5);
    expect((counts.vespa ?? 0) / total).toBeLessThan(0.1);
    expect(counts.bebek ?? 0).toBeGreaterThan(0);
    expect(counts.sport ?? 0).toBeGreaterThan(0);
    expect(kosLifePlan({ rooms: 4, floors: 2, seed: 3 })).toEqual(kosLifePlan({ rooms: 4, floors: 2, seed: 3 }));
  });
});
