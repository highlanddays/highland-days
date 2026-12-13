import { Box3, type Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { fightingPairs, solidBoxes, stubCanvas } from '../../../tests/support/faces';
import { KOS, KOS_MINIMALIS, STOREY, VEHICLES } from '../../config/world';
import { kosMinimalis } from './kos-minimalis';
import {
  DEFAULT_KOS_MINIMALIS,
  kosMinimalisBlocks,
  kosMinimalisPlan,
  kosMinimalisShape,
  motorSpots,
  type KosMinimalisSpec,
} from './kos-minimalis-plan';

const VARIANTS: Partial<KosMinimalisSpec>[] = KOS_MINIMALIS.claddings.flatMap((cladding) =>
  KOS_MINIMALIS.floors.flatMap((floors) =>
    [false, true].map((mirror) => ({ cladding, floors, mirror, seed: floors * 3 + Number(mirror) })),
  ),
);

const count = (root: Object3D, name: string): number => {
  let n = 0;
  root.traverse((o) => {
    if (o.name === name) n++;
  });
  return n;
};

const boxesOf = (root: Object3D, name: string): Box3[] => {
  root.updateMatrixWorld(true);
  const out: Box3[] = [];
  root.traverse((o) => {
    if (o.name === name) out.push(new Box3().setFromObject(o));
  });
  return out;
};

const midX = (b: Box3): number => (b.min.x + b.max.x) / 2;
const longest = Math.max(...Object.values(VEHICLES).map((v) => v.length));

describe('denah kos minimalis (P1B-32c)', () => {
  it('ukuran & lantai dijepit ke batas data; kamar di dua sisi koridor dalam', () => {
    const s = kosMinimalisShape({ w: 40, d: 2, floors: 9, mirror: false });
    expect(s.w).toBe(KOS_MINIMALIS.w.max);
    expect(s.d).toBe(KOS_MINIMALIS.d.min);
    expect(s.floors).toBe(KOS_MINIMALIS.floors[0]);
    for (const floors of KOS_MINIMALIS.floors) {
      const t = kosMinimalisShape({ ...DEFAULT_KOS_MINIMALIS, floors });
      expect(t.rooms).toBe(floors * t.sideRooms * 2);
      expect(t.top).toBeCloseTo(STOREY.base + floors * STOREY.floor);
    }
  });

  it.each([false, true])('pintu utama di samping dinding aksen, gerbang di sisi pintu, parkir di sisi lain (cermin %s)', (mirror) => {
    const s = kosMinimalisShape({ ...DEFAULT_KOS_MINIMALIS, mirror });
    expect(s.entry).toBe(mirror ? -1 : 1);
    expect(Math.sign(s.doorX)).toBe(s.entry);
    expect(Math.abs(s.feature.to - s.feature.from)).toBeCloseTo(KOS_MINIMALIS.feature.w);
    const door = { from: s.doorX - KOS_MINIMALIS.entry.w / 2, to: s.doorX + KOS_MINIMALIS.entry.w / 2 };
    expect(door.to <= s.feature.from + 1e-9 || door.from >= s.feature.to - 1e-9).toBe(true);
    expect(door.to <= s.park.from + 1e-9 || door.from >= s.park.to - 1e-9).toBe(true);
    expect(s.gate.to - s.gate.from).toBeCloseTo(KOS_MINIMALIS.gate.w);
    expect(Math.abs(s.gate.to)).toBeLessThanOrEqual(s.w / 2);
    expect(Math.abs(s.gate.from)).toBeLessThanOrEqual(s.w / 2);
  });

  it('motor penghuni 4–7 di bawah atap parkir, tidak saling tabrak & tidak menghalangi pintu; tetap per seed', () => {
    for (const mirror of [false, true])
      for (let seed = 1; seed <= 30; seed++) {
        const spec = { ...DEFAULT_KOS_MINIMALIS, mirror, seed };
        const s = kosMinimalisShape(spec);
        const motors = kosMinimalisPlan(spec).filter((x) => x.item === 'motor');
        expect(motors.length).toBeGreaterThanOrEqual(Math.min(KOS_MINIMALIS.motors.min, motorSpots(s).length));
        expect(motors.length).toBeLessThanOrEqual(KOS_MINIMALIS.motors.max);
        for (const m of motors) {
          expect(m.x).toBeGreaterThan(s.park.from);
          expect(m.x).toBeLessThan(s.park.to);
          expect(m.z - longest / 2).toBeGreaterThan(s.front);
          expect(m.z + longest / 2).toBeLessThan(s.line - KOS_MINIMALIS.park.back);
        }
        const xs = motors.map((m) => m.x).sort((a, b) => a - b);
        for (let i = 1; i < xs.length; i++) expect((xs[i] ?? 0) - (xs[i - 1] ?? 0)).toBeGreaterThanOrEqual(KOS_MINIMALIS.motors.gap - 1e-9);
      }
    expect(kosMinimalisPlan({ ...DEFAULT_KOS_MINIMALIS, seed: 4 })).toEqual(kosMinimalisPlan({ ...DEFAULT_KOS_MINIMALIS, seed: 4 }));
  });

  it.each(KOS_MINIMALIS.floors)('%i lantai: AC luar tiap kamar di dinding samping, di bawah jendela', (floors) => {
    const spec = { ...DEFAULT_KOS_MINIMALIS, floors };
    const s = kosMinimalisShape(spec);
    const acs = kosMinimalisPlan(spec).filter((x) => x.item === 'ac');
    expect(acs).toHaveLength(s.rooms);
    for (const ac of acs) {
      expect(ac.wall).toBe(true);
      expect(Math.abs(ac.x)).toBeCloseTo(s.w / 2);
      expect(Math.abs(ac.z)).toBeLessThan(s.d / 2);
      const floor = Math.round((ac.y - STOREY.base - KOS_MINIMALIS.side.ac.y) / STOREY.floor);
      expect(ac.y + KOS.items.ac.h).toBeLessThan(STOREY.base + floor * STOREY.floor + 1.35 - 0.55);
    }
  });

  it('blok tabrakan: badan, pagar depan dengan celah gerbang, pagar samping', () => {
    for (const mirror of [false, true]) {
      const s = kosMinimalisShape({ ...DEFAULT_KOS_MINIMALIS, mirror });
      const blocks = kosMinimalisBlocks({ ...DEFAULT_KOS_MINIMALIS, mirror });
      expect(blocks[0]).toEqual({ x: 0, z: 0, w: s.w, d: s.d });
      const front = blocks.filter((b) => Math.abs(b.z - s.line) < 0.3);
      expect(front.length).toBeGreaterThanOrEqual(1);
      for (const b of front) expect(b.x + b.w / 2 <= s.gate.from + 1e-9 || b.x - b.w / 2 >= s.gate.to - 1e-9).toBe(true);
      expect(blocks.filter((b) => b.d === KOS_MINIMALIS.yard)).toHaveLength(2);
    }
  });
});

describe('model kos minimalis (P1B-32c)', () => {
  beforeAll(stubCanvas);

  it.each(VARIANTS)('utuh tanpa z-fighting: %j', (v) => {
    expect(fightingPairs(solidBoxes(kosMinimalis(v)))).toEqual([]);
  });

  it.each(VARIANTS)('gedung setinggi lantainya, menapak tanah, koridor dalam: satu pintu utama di depan: %j', (v) => {
    const root = kosMinimalis(v);
    const s = kosMinimalisShape({ ...DEFAULT_KOS_MINIMALIS, ...v });
    const all = new Box3().setFromObject(root);
    expect(all.min.y).toBeGreaterThanOrEqual(-0.05);
    expect(all.max.y).toBeGreaterThan(s.top);
    expect(count(root, 'pintu-utama')).toBe(1);
    expect(count(root, 'door')).toBe(0);
    expect(Math.sign(midX(boxesOf(root, 'pintu-utama')[0] ?? new Box3()))).toBe(s.entry);
    expect(count(root, 'jendela-kamar')).toBe(s.floors * s.sideRooms * 2);
    expect(count(root, 'kisi-kayu')).toBeGreaterThan(10);
    expect(count(root, 'dinding-aksen')).toBe(1);
    expect(count(root, 'kanopi-beton')).toBe(1);
    expect(count(root, 'atap-parkir')).toBe(1);
  });

  it('bingkai fasad hanya di lantai atas, atap parkir & kanopi di bawahnya', () => {
    const root = kosMinimalis({ floors: 3 });
    const frame = Math.min(...boxesOf(root, 'bingkai-fasad').map((b) => b.min.y));
    expect(frame).toBeGreaterThan(STOREY.base + STOREY.floor);
    for (const name of ['atap-parkir', 'kanopi-beton'])
      expect(Math.max(...boxesOf(root, name).map((b) => b.max.y))).toBeLessThanOrEqual(frame + 1e-6);
  });

  it('gerbang geser di garis pagar, terbuka ke sisi parkir, di atas rel', () => {
    for (const mirror of [false, true]) {
      const s = kosMinimalisShape({ ...DEFAULT_KOS_MINIMALIS, mirror });
      const root = kosMinimalis({ mirror });
      const [leaf] = boxesOf(root, 'gerbang-geser');
      const [rail] = boxesOf(root, 'rel-gerbang');
      expect(leaf && rail).toBeTruthy();
      if (!leaf || !rail) return;
      expect(leaf.max.z).toBeLessThan(s.line);
      expect(leaf.min.z).toBeGreaterThan(s.line - 0.5);
      expect(Math.sign(midX(leaf) - s.gateX)).toBe(-s.entry);
      expect(leaf.min.y).toBeCloseTo(rail.max.y, 3);
    }
  });

  it('papan nama kos di dinding aksen hanya bila diisi', () => {
    expect(count(kosMinimalis({ sign: '' }), 'papan-nama-kos')).toBe(0);
    expect(count(kosMinimalis({ sign: 'Kos Griya Asri' }), 'papan-nama-kos')).toBe(1);
  });
});
