import { describe, expect, it } from 'vitest';
import { HEIGHT_STEP, WATER, WATERFALL } from '../../config/world';
import type { AreaData, MapObject } from '../map/logic';
import { fallReach, riverExits, waterSurface, waterfallOf, waterfallsOf } from './logic';

const W = 6;
const H = 8;
function area(): AreaData {
  const terrain: string[] = Array.from({ length: W * H }, () => 'grass');
  const heights = Array.from({ length: W * H }, (_, i) => (Math.floor(i / W) < 4 ? 1 : 0));
  for (let y = 0; y < H; y++) for (const x of [2, 3]) terrain[y * W + x] = 'water';
  return {
    id: 't',
    width: W,
    height: H,
    terrain,
    heights,
    farmable: [],
    collisions: [],
    objects: [],
    spawns: {},
    settings: {},
  };
}
const fall = (props: MapObject['props'], x = 2, y = 3.5, w = 2, h = 0.5): MapObject => ({
  id: 1,
  kind: 'waterfall',
  name: '',
  x,
  y,
  w,
  h,
  props,
});

describe('permukaan air mengikuti ketinggian petak', () => {
  it('air di dataran tingkat 1 lebih tinggi satu langkah dari air di bawah', () => {
    const a = area();
    expect(waterSurface(a, 2.5, 1.5)).toBeCloseTo(HEIGHT_STEP + WATER.surface);
    expect(waterSurface(a, 2.5, 6.5)).toBeCloseTo(WATER.surface);
    expect(waterSurface(a, -3, 99)).toBeCloseTo(WATER.surface);
  });
});

describe('air terjun', () => {
  it('arah s: garis jatuh di tepi selatan kotak, dari permukaan atas ke bawah', () => {
    const w = waterfallOf(area(), fall({ dir: 's' }));
    expect(w).toMatchObject({ dir: 's', from: { x: 2, z: 4 }, to: { x: 4, z: 4 }, normal: { x: 0, z: 1 } });
    expect(w?.top).toBeCloseTo(HEIGHT_STEP + WATER.surface);
    expect(w?.bottom).toBeCloseTo(WATER.surface);
  });

  it('arah n (aliran naik) ditolak karena air harus jatuh ke bawah', () => {
    expect(waterfallOf(area(), fall({ dir: 'n' }, 2, 4, 2, 0.5))).toBeNull();
  });

  it('ditolak kalau tidak ada air di atas atau di bawah, atau arah tidak dikenal', () => {
    expect(waterfallOf(area(), fall({ dir: 's' }, 0, 3.5, 1, 0.5))).toBeNull();
    expect(waterfallOf(area(), fall({ dir: 'x' }))).toBeNull();
  });

  it('arah e/w memakai tepi vertikal', () => {
    const a = area();
    for (let y = 0; y < H; y++) {
      (a.terrain as string[])[y * W + 4] = 'water';
      a.heights[y * W + 4] = 0;
      a.heights[y * W + 3] = 1;
    }
    const w = waterfallOf(a, fall({ dir: 'e' }, 3.5, 5, 0.5, 2));
    expect(w).toMatchObject({ from: { x: 4, z: 5 }, to: { x: 4, z: 7 }, normal: { x: 1, z: 0 } });
  });

  it('waterfallsOf hanya mengambil objek waterfall yang sah', () => {
    const a = area();
    a.objects = [fall({ dir: 's' }), { ...fall({ dir: 'n' }), id: 2 }, { ...fall({ dir: 's' }), id: 3, kind: 'zone' }];
    expect(waterfallsOf(a)).toHaveLength(1);
  });
});

describe('lemparan air terjun mengikuti bentuk tebing (P1B-48)', () => {
  const clear = (reach: number, top: number, bottom: number, ground: (out: number) => number) => {
    for (let out = 0.1; out < reach; out += 0.05) expect(top - (top - bottom) * (out / reach) ** 2).toBeGreaterThan(ground(out));
  };

  it('tebing tegak: air jatuh dekat dinding', () => {
    expect(fallReach(3, 0, () => 0)).toBeCloseTo(WATERFALL.throw[0] * Math.sqrt(3));
  });

  it('tebing rendah yang turun dalam setengah meter: air tidak menyembur jauh melewati kolam', () => {
    expect(fallReach(1, 0, (out) => Math.max(0, 1 - out * 2))).toBeLessThan(0.65);
  });

  it('tebing miring: air terlempar lebih jauh sehingga tidak menembus tanah', () => {
    for (const slope of [1.5, 2, 4]) {
      const ground = (out: number) => Math.max(0, 3 - 0.05 - out * slope);
      const reach = fallReach(3, 0, ground);
      expect(reach).toBeGreaterThan(WATERFALL.throw[0] * Math.sqrt(3));
      clear(reach, 3, 0, ground);
    }
  });
});

describe('sungai tidak buntu: keluar peta lewat tepi', () => {
  const flat = (w: number, h: number, water: [number, number][]): AreaData => {
    const terrain = Array.from({ length: w * h }, () => 'grass');
    for (const [x, y] of water) terrain[y * w + x] = 'water';
    return { ...area(), width: w, height: h, terrain, heights: Array.from({ length: w * h }, () => 0), objects: [] };
  };

  it('air setinggi tanah dasar di tepi peta jadi pintu keluar sungai per sisi', () => {
    const a = flat(5, 4, [
      [0, 1],
      [0, 2],
      [2, 3],
      [3, 3],
      [4, 0],
    ]);
    expect(riverExits(a)).toEqual([
      { side: 'n', from: 4, to: 5 },
      { side: 's', from: 2, to: 4 },
      { side: 'w', from: 1, to: 3 },
      { side: 'e', from: 0, to: 1 },
    ]);
  });

  it('air di dataran tinggi di tepi peta (mata air) tidak diteruskan keluar', () => {
    const a = area();
    expect(riverExits(a).filter((e) => e.side === 'n')).toEqual([]);
    expect(riverExits(a).filter((e) => e.side === 's')).toEqual([{ side: 's', from: 2, to: 4 }]);
  });
});
