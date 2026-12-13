import { Box3, type Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { fightingPairs, solidBoxes, stubCanvas } from '../../../tests/support/faces';
import { HOUSE, KOS_RUMAH, STOREY, VEHICLES } from '../../config/world';
import { rumahKos } from './kos-rumah';
import { DEFAULT_RUMAH_KOS, rumahKosBlocks, rumahKosPlan, rumahKosShape, type RumahKosSpec } from './kos-rumah-plan';

const VARIANTS: Partial<RumahKosSpec>[] = KOS_RUMAH.roofs.flatMap((roof) =>
  KOS_RUMAH.floors.flatMap((floors) => [false, true].map((mirror) => ({ roof, floors, mirror, seed: floors * 5 + Number(mirror) }))),
);

const count = (root: Object3D, name: string): number => {
  let n = 0;
  root.traverse((o) => {
    if (o.name === name) n++;
  });
  return n;
};

const boxOf = (root: Object3D, name: string): Box3 => {
  root.updateMatrixWorld(true);
  const found = root.getObjectByName(name);
  if (!found) throw new Error(name);
  return new Box3().setFromObject(found);
};

const midX = (b: Box3): number => (b.min.x + b.max.x) / 2;

describe('denah rumah dijadikan kos (P1B-32b)', () => {
  it('ukuran & lantai dijepit ke batas data; kamar = lantai × kamar per lantai', () => {
    const s = rumahKosShape({ w: 30, d: 1, floors: 7, mirror: false });
    expect(s.w).toBe(KOS_RUMAH.w.max);
    expect(s.d).toBe(KOS_RUMAH.d.min);
    expect(s.floors).toBe(KOS_RUMAH.floors[0]);
    for (const floors of KOS_RUMAH.floors) {
      const t = rumahKosShape({ ...DEFAULT_RUMAH_KOS, floors });
      expect(t.rooms).toBe(floors * KOS_RUMAH.roomsPerFloor);
      expect(t.top).toBeCloseTo(STOREY.base + floors * STOREY.floor);
    }
  });

  it.each([false, true])('menara toren di belakang rumah, di sisi pintu samping, berlawanan dengan carport (cermin %s)', (mirror) => {
    const s = rumahKosShape({ ...DEFAULT_RUMAH_KOS, mirror });
    expect(s.carport).toBe(mirror ? -1 : 1);
    expect(s.side).toBe(-s.carport);
    expect(s.tower.z + s.tower.span / 2).toBeLessThan(-s.d / 2);
    expect(Math.sign(s.tower.x)).toBe(s.side);
    expect(s.tower.h).toBeGreaterThan(s.top);
  });

  it('motor penghuni 3–5 di halaman, tidak menghalangi gerbang & tidak saling tabrak; tetap per seed', () => {
    const s = rumahKosShape(DEFAULT_RUMAH_KOS);
    const vehicleLength = Math.max(...Object.values(VEHICLES).map((v) => v.length));
    for (let seed = 1; seed <= 40; seed++) {
      const motors = rumahKosPlan({ ...DEFAULT_RUMAH_KOS, seed }).filter((x) => x.item === 'motor');
      expect(motors.length).toBeGreaterThanOrEqual(KOS_RUMAH.motors.min);
      expect(motors.length).toBeLessThanOrEqual(KOS_RUMAH.motors.max);
      for (const m of motors) {
        expect(m.vehicle).toBeDefined();
        expect(Math.abs(m.x)).toBeGreaterThan(HOUSE.yard.gate / 2);
        expect(Math.abs(m.x)).toBeLessThan(s.w / 2);
        expect(m.z - vehicleLength / 2).toBeGreaterThan(s.front);
        expect(m.z + vehicleLength / 2).toBeLessThan(s.line);
        expect(Math.abs(Math.abs(m.turn) - Math.PI / 2)).toBeLessThanOrEqual(KOS_RUMAH.motors.jitter / 2 + 1e-9);
      }
      const xs = motors.map((m) => m.x).sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i++) expect((xs[i] ?? 0) - (xs[i - 1] ?? 0)).toBeGreaterThanOrEqual(KOS_RUMAH.motors.gap - 1e-9);
    }
    expect(rumahKosPlan({ ...DEFAULT_RUMAH_KOS, seed: 8 })).toEqual(rumahKosPlan({ ...DEFAULT_RUMAH_KOS, seed: 8 }));
  });

  it.each(KOS_RUMAH.floors)(
    '%i lantai: meteran per kamar (maks 6) & lampu di dinding samping dekat pintu samping, selang di sisi carport',
    (floors) => {
      const spec = { ...DEFAULT_RUMAH_KOS, floors, seed: 3 };
      const s = rumahKosShape(spec);
      const slots = rumahKosPlan(spec);
      const meters = slots.filter((x) => x.item === 'meter');
      expect(meters).toHaveLength(Math.min(s.rooms, 6));
      for (const m of [...meters, ...slots.filter((x) => x.item === 'lamp')]) {
        expect(m.wall).toBe(true);
        expect(m.x).toBeCloseTo(s.side * (s.w / 2));
        expect(Math.abs(m.z)).toBeLessThan(s.d / 2);
      }
      for (const m of meters) expect(m.z).toBeLessThan(s.sideDoor);
      const [hose] = slots.filter((x) => x.item === 'hose');
      expect(hose?.x).toBeCloseTo(s.carport * (s.w / 2));
      for (const ac of slots.filter((x) => x.item === 'ac')) expect(ac.y).toBeGreaterThan(STOREY.base + STOREY.floor);
    },
  );

  it('blok tabrakan: badan rumah, pagar halaman dengan celah gerbang, kaki menara toren', () => {
    const s = rumahKosShape(DEFAULT_RUMAH_KOS);
    const blocks = rumahKosBlocks(DEFAULT_RUMAH_KOS);
    expect(blocks[0]).toEqual({ x: 0, z: 0, w: s.w, d: s.d });
    const front = blocks.filter((b) => Math.abs(b.z - s.line) < 0.3);
    expect(front).toHaveLength(2);
    for (const b of front) expect(Math.abs(b.x) - b.w / 2).toBeGreaterThanOrEqual(HOUSE.yard.gate / 2 - 1e-9);
    const tower = blocks.at(-1);
    expect(tower?.z).toBeCloseTo(s.tower.z);
    expect(tower?.w).toBeLessThan(s.tower.span);
  });
});

describe('model rumah dijadikan kos (P1B-32b)', () => {
  beforeAll(stubCanvas);

  it.each(VARIANTS)('utuh tanpa z-fighting: %j', (v) => {
    expect(fightingPairs(solidBoxes(rumahKos(v)))).toEqual([]);
  });

  it.each(VARIANTS)('bermassa rumah tinggal setinggi lantainya, menapak tanah: %j', (v) => {
    const root = rumahKos(v);
    const s = rumahKosShape({ ...DEFAULT_RUMAH_KOS, ...v });
    const all = new Box3().setFromObject(root);
    expect(all.min.y).toBeGreaterThanOrEqual(-0.05);
    expect(all.max.y).toBeGreaterThan(s.top);
    expect(count(root, 'pintu-samping')).toBe(1);
    expect(Math.sign(midX(boxOf(root, 'pintu-samping')))).toBe(s.side);
    expect(Math.sign(midX(boxOf(root, 'carport-kos')))).toBe(s.carport);
  });

  it('gerbang geser di garis pagar, digeser ke sisi tanpa carport', () => {
    const s = rumahKosShape(DEFAULT_RUMAH_KOS);
    const gate = boxOf(rumahKos(), 'gerbang-geser');
    expect(gate.max.z).toBeLessThanOrEqual(s.line);
    expect(gate.min.z).toBeGreaterThan(s.line - 0.3);
    expect(Math.sign(midX(gate))).toBe(-s.carport);
  });

  it('papan Terima Kos di pagar hanya bila diisi', () => {
    expect(count(rumahKos({ sign: '' }), 'papan-kos')).toBe(0);
    expect(count(rumahKos({ sign: 'Terima Kos Putri' }), 'papan-kos')).toBeGreaterThan(0);
  });
});
