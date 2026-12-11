import { describe, expect, it } from 'vitest';
import { HOUSE } from '../../config/world';
import {
  allowedFront,
  allowedPlan,
  buildingDeck,
  buildingDoorX,
  carportDoor,
  carportX,
  distinctLook,
  houseLook,
  layoutOf,
  lookKey,
  weighted,
  yardWalls,
  type HouseLook,
} from './variety';

const rng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

describe('pemilih varian rumah per kavling (P1B-25a)', () => {
  it('tabel bobot memilih sesuai proporsi dan menjepit nilai di luar 0–1', () => {
    const table = { a: 1, b: 3 } as const;
    expect(weighted(table, 0)).toBe('a');
    expect(weighted(table, 0.24)).toBe('a');
    expect(weighted(table, 0.26)).toBe('b');
    expect(weighted(table, 1)).toBe('b');
    expect(weighted(table, -5)).toBe('a');
    expect(weighted(table, 9)).toBe('b');
  });

  it('denah L & dua massa hanya untuk kavling cukup lebar', () => {
    expect(allowedPlan('twin', HOUSE.twin.minW)).toBe('twin');
    expect(allowedPlan('twin', HOUSE.ell.minW)).toBe('ell');
    expect(allowedPlan('twin', 4.5)).toBe('box');
    expect(allowedPlan('ell', 4.5)).toBe('box');
    expect(allowedPlan('box', 9)).toBe('box');
  });

  it('balkon butuh 2 lantai, carport butuh pagar & kavling lebar, denah L memakai teras di lekukannya', () => {
    expect(allowedFront('balkon', { plan: 'box', floors: 1, gate: '' }, 6)).toBe('teras');
    expect(allowedFront('balkon', { plan: 'box', floors: 2, gate: '' }, 6)).toBe('balkon');
    expect(allowedFront('carport', { plan: 'box', floors: 1, gate: '' }, 7)).toBe('teras');
    expect(allowedFront('carport', { plan: 'box', floors: 1, gate: 'besi' }, 5)).toBe('teras');
    expect(allowedFront('carport', { plan: 'box', floors: 1, gate: 'besi' }, 7)).toBe('carport');
    expect(allowedFront('teras', { plan: 'ell', floors: 1, gate: '' }, 7)).toBe('');
    expect(allowedFront('carport', { plan: 'ell', floors: 1, gate: 'besi' }, 7)).toBe('');
  });

  it('deterministik dari benih: benih sama = rumah sama, semua pilihan sah', () => {
    for (let seed = 1; seed < 200; seed++) {
      const w = 4.5 + (seed % 7) * 0.5;
      const a = houseLook(rng(seed), w);
      expect(houseLook(rng(seed), w)).toEqual(a);
      expect(allowedPlan(a.plan, w)).toBe(a.plan);
      expect(allowedFront(a.front, a, w)).toBe(a.front);
      if (a.plan === 'twin') expect(a.floors).toBe(2);
      if (a.plan !== 'box') expect(a.roof).not.toBe('flat');
      expect(HOUSE.looks.walls).toContain(a.wallColor);
      expect(HOUSE.looks.roofs).toContain(a.roofColor);
      expect(Math.abs(a.doorX)).toBeLessThanOrEqual(w / 2 - 0.6);
    }
  });

  it('deret rumah tidak kembar: tetangga beda warna dinding & beda kombinasi denah+atap, dan deret beragam', () => {
    const rand = rng(2026);
    const row: HouseLook[] = [];
    for (let i = 0; i < 40; i++) row.push(distinctLook(rand, 6, row.slice(-1)));
    for (let i = 1; i < row.length; i++) {
      const [a, b] = [row[i - 1], row[i]] as [HouseLook, HouseLook];
      expect(a.wallColor).not.toBe(b.wallColor);
      expect(a.plan === b.plan && a.roof === b.roof).toBe(false);
    }
    expect(new Set(row.map(lookKey)).size).toBeGreaterThanOrEqual(35);
    for (const key of ['plan', 'roof', 'front', 'gate', 'window'] as const) expect(new Set(row.map((l) => l[key])).size).toBeGreaterThan(2);
  });
});

describe('tata letak rumah: pintu, pagar & dek teras (P1B-25a)', () => {
  it('pintu denah L di tengah lekukan, dua massa di tengah massa tinggi, cermin membalik sisi', () => {
    const ell = layoutOf({ plan: 'ell', mirror: false, w: 6, d: 4.5, doorX: 1 });
    expect(ell.doorX).toBeCloseTo(-ell.wing / 2);
    expect(layoutOf({ plan: 'ell', mirror: true, w: 6, d: 4.5, doorX: 1 }).doorX).toBeCloseTo(ell.wing / 2);
    const twin = layoutOf({ plan: 'twin', mirror: false, w: 6, d: 4.5, doorX: 0 });
    expect(twin.doorX).toBeCloseTo(-(3 - twin.split / 2));
    expect(layoutOf({ plan: 'box', mirror: false, w: 6, d: 4.5, doorX: 1.25 }).doorX).toBe(1.25);
    expect(layoutOf({ plan: 'twin', mirror: false, w: 5, d: 4.5, doorX: 0.5 }).plan).toBe('box');
  });

  it('pintu dari properti peta sama dengan tata letak, toko selalu kotak', () => {
    expect(buildingDoorX({ plan: 'ell', w: 6, d: 4.5 })).toBeCloseTo(-1.26);
    expect(buildingDoorX({ plan: 'twin', mirror: true, w: 6, d: 4.5 })).toBeCloseTo(1.32);
    expect(buildingDoorX({ plan: 'ell', w: 6, d: 4.5, sign: 'Toko', doorX: 0.5 })).toBe(0.5);
    expect(buildingDoorX({})).toBe(0);
  });

  it('pagar halaman: gerbang tepat di depan pintu, dua sisi menempel rumah, tidak ada celah lain', () => {
    for (const doorX of [-1.75, -1, 0, 0.5, 1.75]) {
      const walls = yardWalls(6, 4.5, doorX);
      const line = 4.5 / 2 + HOUSE.yard.d;
      const front = walls.filter((r) => r.w > r.h).sort((a, b) => a.x - b.x);
      const sides = walls.filter((r) => r.h > r.w);
      expect(sides).toHaveLength(2);
      for (const s of sides) {
        expect(s.z).toBeCloseTo(2.25);
        expect(s.h).toBeCloseTo(HOUSE.yard.d);
      }
      for (const f of front) expect(f.z + f.h / 2).toBeCloseTo(line);
      const covered = front.reduce((sum, f) => sum + f.w, 0);
      expect(covered).toBeCloseTo(6 - HOUSE.yard.gate);
      const left = front[0];
      const right = front[front.length - 1];
      if (left && right) {
        expect(left.x).toBeCloseTo(-3);
        expect(right.x + right.w).toBeCloseTo(3);
      }
      if (front.length === 2 && left && right) expect((left.x + left.w + right.x) / 2).toBeCloseTo(doorX);
    }
  });

  it('carport di sisi seberang pintu, tidak menimpa gerbang', () => {
    for (const mirror of [false, true]) {
      const door = carportDoor(7, mirror);
      const x = carportX(7, mirror);
      expect(Math.sign(door)).toBe(-Math.sign(x));
      expect(Math.abs(x - door)).toBeGreaterThan(HOUSE.carport.w / 2 + HOUSE.yard.gate / 2);
    }
  });

  it('dek teras/balkon untuk anak tangga: lebar sesuai bagiannya, tidak ada untuk denah L', () => {
    expect(buildingDeck({ front: 'teras', w: 6 })).toEqual({ w: HOUSE.teras.w, d: HOUSE.teras.d });
    expect(buildingDeck({ front: 'balkon', floors: 2, w: 6 })).toEqual({ w: HOUSE.balcony.w, d: HOUSE.balcony.d });
    expect(buildingDeck({ front: 'balkon', floors: 1, w: 6 })).toEqual({ w: HOUSE.teras.w, d: HOUSE.teras.d });
    expect(buildingDeck({ front: 'teras', plan: 'ell', w: 6 })).toBeNull();
    expect(buildingDeck({ w: 6 })).toBeNull();
  });
});
