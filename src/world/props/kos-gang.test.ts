import { Box3, type Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { fightingPairs, solidBoxes, stubCanvas } from '../../../tests/support/faces';
import { HOUSE, KOS_GANG, STOREY, VEHICLES } from '../../config/world';
import { kosGang } from './kos-gang';
import {
  boundaryRuns,
  courtMotorSpots,
  DEFAULT_KOS_GANG,
  gangRooms,
  kosGangBlocks,
  kosGangPlan,
  kosGangShape,
  type KosGangSpec,
} from './kos-gang-plan';

const VARIANTS: Partial<KosGangSpec>[] = KOS_GANG.covers.flatMap((cover) =>
  [2, 3, 4].flatMap((rooms) => [false, true].map((mirror) => ({ cover, rooms, mirror, seed: rooms * 5 + Number(mirror) }))),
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

const longest = Math.max(...Object.values(VEHICLES).map((v) => v.length));
const overlaps = (a: { x: number; z: number; w: number; d: number }, x: number, z: number): boolean =>
  Math.abs(x - a.x) < a.w / 2 && Math.abs(z - a.z) < a.d / 2;

describe('denah kos bergang sempit (P1B-32d)', () => {
  it('jumlah kamar & kedalaman rumah dijepit ke batas data; kamar 1 lantai saling berhadapan', () => {
    const s = kosGangShape({ d: 30, rooms: 9, mirror: false });
    expect(s.d).toBe(KOS_GANG.house.d.max);
    expect(s.perRow).toBe(KOS_GANG.rooms.max);
    expect(kosGangShape({ d: 1, rooms: 0, mirror: false }).perRow).toBe(KOS_GANG.rooms.min);
    const t = kosGangShape(DEFAULT_KOS_GANG);
    const rooms = gangRooms(t);
    expect(rooms).toHaveLength(t.rooms);
    for (const index of [0, 1, 2]) {
      const pair = rooms.filter((r) => r.index === index);
      expect(pair.map((r) => r.row).sort()).toEqual([-1, 1]);
      expect(pair[0]?.z).toBeCloseTo(pair[1]?.z ?? 0);
    }
    expect(t.eave).toBeCloseTo(STOREY.base + KOS_GANG.room.h);
  });

  it.each([false, true])('lorong samping rumah induk menyambung ke pelataran & gang; rumah induk di depan (cermin %s)', (mirror) => {
    const s = kosGangShape({ ...DEFAULT_KOS_GANG, mirror });
    expect(Math.sign(s.lorongX)).toBe(s.side);
    expect(s.houseW + KOS_GANG.lorong).toBeCloseTo(s.w);
    expect(Math.sign(s.houseX)).toBe(-s.side);
    expect(s.court).toBeLessThan(s.back);
    expect(s.end).toBeLessThan(s.court);
    expect(s.rear).toBeLessThan(s.end);
    const blocks = kosGangBlocks({ ...DEFAULT_KOS_GANG, mirror });
    const walk: [number, number][] = [
      [s.gateX, s.line + 0.3],
      [s.gateX, s.line - 0.3],
      [s.lorongX, s.front - 1],
      [s.lorongX, s.back - 0.2],
      [s.lorongX, (s.back + s.court) / 2],
      [0, (s.back + s.court) / 2],
      [0, s.court - 1],
      [0, s.end + 0.3],
    ];
    for (const [x, z] of walk)
      expect(
        blocks.some((b) => overlaps(b, x, z)),
        `${x.toFixed(2)},${z.toFixed(2)}`,
      ).toBe(false);
    for (const z of [s.court - 0.5, s.end + 0.5]) {
      expect(blocks.some((b) => overlaps(b, s.rowX, z))).toBe(true);
      expect(blocks.some((b) => overlaps(b, -s.rowX, z))).toBe(true);
    }
    expect(blocks.some((b) => overlaps(b, 0, s.end - 0.5))).toBe(true);
    expect(blocks.some((b) => overlaps(b, s.houseX, 0))).toBe(true);
  });

  it('tembok batas tinggi sepanjang lorong & pelataran, pagar rendah di halaman depan', () => {
    const s = kosGangShape(DEFAULT_KOS_GANG);
    const runs = boundaryRuns(s);
    expect(runs.filter((r) => r.high)).toHaveLength(2);
    for (const r of runs) expect(r.to).toBeGreaterThan(r.from);
    const lorong = runs.filter((r) => Math.sign(r.x) === s.side);
    expect(Math.min(...lorong.map((r) => r.from))).toBeCloseTo(s.court);
    expect(Math.max(...lorong.map((r) => r.to))).toBeCloseTo(s.line);
  });

  it('motor penghuni 2–4 di pelataran belakang rumah, di luar jalur lorong → gang; tetap per seed', () => {
    for (const mirror of [false, true])
      for (let seed = 1; seed <= 30; seed++) {
        const spec = { ...DEFAULT_KOS_GANG, mirror, seed };
        const s = kosGangShape(spec);
        const motors = kosGangPlan(spec).filter((x) => x.item === 'motor');
        expect(motors.length).toBeGreaterThanOrEqual(Math.min(KOS_GANG.motors.min, courtMotorSpots(s).length));
        expect(motors.length).toBeLessThanOrEqual(KOS_GANG.motors.max);
        for (const m of motors) {
          expect(m.z + longest / 2).toBeLessThan(s.back);
          expect(m.z - longest / 2).toBeGreaterThan(s.court);
          expect(Math.sign(m.x)).toBe(-s.side);
          expect(Math.abs(m.x)).toBeGreaterThan(KOS_GANG.gang / 2);
          expect(Math.abs(m.x)).toBeLessThan(s.w / 2);
        }
      }
    expect(kosGangPlan({ ...DEFAULT_KOS_GANG, seed: 4 })).toEqual(kosGangPlan({ ...DEFAULT_KOS_GANG, seed: 4 }));
  });

  it('meteran & lampu di dinding gang tiap kamar', () => {
    const s = kosGangShape(DEFAULT_KOS_GANG);
    const plan = kosGangPlan(DEFAULT_KOS_GANG);
    for (const item of ['meter', 'lamp'] as const) {
      const list = plan.filter((x) => x.item === item);
      expect(list).toHaveLength(s.rooms);
      for (const x of list) {
        expect(x.wall).toBe(true);
        expect(Math.abs(x.x)).toBeCloseTo(KOS_GANG.gang / 2);
        expect(x.z).toBeLessThan(s.court);
        expect(x.z).toBeGreaterThan(s.end);
      }
    }
  });

  it('pagar depan dengan celah gerbang di depan lorong', () => {
    for (const mirror of [false, true]) {
      const s = kosGangShape({ ...DEFAULT_KOS_GANG, mirror });
      const front = kosGangBlocks({ ...DEFAULT_KOS_GANG, mirror }).filter((b) => Math.abs(b.z - s.line) < 0.3 && b.w > b.d);
      expect(front.length).toBeGreaterThanOrEqual(1);
      const gate = { from: s.gateX - HOUSE.yard.gate / 2, to: s.gateX + HOUSE.yard.gate / 2 };
      for (const b of front) expect(b.x + b.w / 2 <= gate.from + 1e-9 || b.x - b.w / 2 >= gate.to - 1e-9).toBe(true);
    }
  });
});

describe('model kos bergang sempit (P1B-32d)', () => {
  beforeAll(stubCanvas);

  it.each(VARIANTS)('utuh tanpa z-fighting: %j', (v) => {
    expect(fightingPairs(solidBoxes(kosGang(v)))).toEqual([]);
  });

  it.each(VARIANTS)('rumah induk, deret kamar berhadapan, atap gang, kamar mandi & toren: %j', (v) => {
    const root = kosGang(v);
    const s = kosGangShape({ ...DEFAULT_KOS_GANG, ...v });
    const all = new Box3().setFromObject(root);
    expect(all.min.y).toBeGreaterThanOrEqual(-0.05);
    expect(count(root, 'rumah-induk')).toBe(1);
    expect(count(root, 'deret-kamar')).toBe(2);
    expect(count(root, 'pintu-kamar')).toBe(s.rooms);
    expect(count(root, 'jendela-kamar')).toBe(s.rooms);
    expect(count(root, 'kamar-mandi')).toBe(1);
    expect(count(root, 'toren')).toBe(1);
    expect(count(root, v.cover === 'seng' ? 'atap-gang' : 'atap-fiber')).toBe(1);
    expect(count(root, 'jemuran')).toBeGreaterThanOrEqual(KOS_GANG.line.min);
    expect(count(root, 'pintu-lorong')).toBe(1);
  });

  it('pintu kamar menghadap gang, atap gang di atas atap deret, jemuran di bawahnya', () => {
    const root = kosGang({ cover: 'fiber' });
    const s = kosGangShape(DEFAULT_KOS_GANG);
    for (const door of boxesOf(root, 'pintu-kamar')) {
      expect(Math.abs((door.min.x + door.max.x) / 2)).toBeLessThan(KOS_GANG.gang / 2 + 0.15);
      expect(door.max.z).toBeLessThan(s.court);
    }
    const [cover] = boxesOf(root, 'atap-fiber');
    const sheets = boxesOf(root, 'atap-seng');
    expect(cover).toBeTruthy();
    expect(sheets).toHaveLength(2);
    for (const sheet of sheets) expect(sheet.max.y).toBeLessThan(cover?.min.y ?? 0);
    for (const cloth of boxesOf(root, 'jemuran')) {
      expect(cloth.max.y).toBeLessThan(cover?.min.y ?? 0);
      expect(cloth.min.y).toBeGreaterThan(1.7);
    }
  });

  it('atap seng deret miring ke luar, tinggi di sisi gang', () => {
    const root = kosGang({});
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (o.name !== 'atap-seng') return;
      const side = Math.sign(o.position.x);
      expect(Math.sign(o.rotation.z)).toBe(-side);
    });
  });

  it('benda tipis & atap fiber tidak memudarkan bangunan (seeThrough), atap seng tetap penghalang', () => {
    const flagged = (root: Object3D, name: string): boolean[] => {
      const out: boolean[] = [];
      root.traverse((o) => {
        if (o.name === name) out.push(o.userData.seeThrough === true);
      });
      return out;
    };
    const fiber = kosGang({ cover: 'fiber' });
    for (const name of ['atap-fiber', 'jemuran', 'tali-jemuran', 'gording', 'tiang-atap']) {
      expect(flagged(fiber, name).length).toBeGreaterThan(0);
      expect(flagged(fiber, name).every(Boolean)).toBe(true);
    }
    expect(flagged(kosGang({ cover: 'seng' }), 'atap-gang')).toEqual([false]);
    expect(flagged(fiber, 'deret-kamar').some(Boolean)).toBe(false);
  });

  it('papan kos di pagar depan hanya bila diisi', () => {
    expect(count(kosGang({ sign: '' }), 'papan-kos')).toBe(0);
    expect(count(kosGang({ sign: 'Terima Kos Putra' }), 'papan-kos')).toBe(1);
  });
});
