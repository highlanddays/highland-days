import { describe, expect, it } from 'vitest';
import { GRASS } from '../../config/world';
import { elevation, type AreaData, type MapObject } from '../map/logic';
import { clearings, distanceKeep, grassBlocks, grassSway, grassWeight, lushAt, scatterGrass, visibleCount, type GrassClump } from './grass';

const tileset = { image: 'x.png', columns: 4, rows: 2, terrainTiles: {} };

function meadow(
  width: number,
  height: number,
  paint: (x: number, y: number) => string = () => 'grass',
  objects: MapObject[] = [],
): AreaData {
  const terrain: string[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) terrain.push(paint(x, y));
  return {
    id: 'uji',
    width,
    height,
    terrain,
    heights: terrain.map(() => 0),
    farmable: terrain.map((t) => t === 'tilled'),
    collisions: [],
    objects,
    spawns: {},
    tileset,
    settings: {},
  };
}

const obj = (kind: MapObject['kind'], x: number, y: number, w: number, h: number, props: MapObject['props'] = {}): MapObject => ({
  id: 1,
  kind,
  name: '',
  x,
  y,
  w,
  h,
  props,
});

const inside = (a: AreaData) => (c: GrassClump) => c.x >= 0 && c.z >= 0 && c.x < a.width && c.z < a.height;

describe('scatterGrass', () => {
  it('padang rumput lebat & deterministik, sampai ke tanah lanjutan di luar peta', () => {
    const a = meadow(20, 20);
    const clumps = scatterGrass(a, () => false);
    const within = clumps.filter(inside(a));
    expect(within.length / (20 * 20)).toBeGreaterThan(1.5);
    expect(clumps.length).toBeGreaterThan(within.length);
    expect(Math.min(...clumps.map((c) => c.x))).toBeLessThan(-GRASS.reach + 1);
    expect(scatterGrass(a, () => false)).toEqual(clumps);
  });

  it('bukan rumput (tanah, jalan setapak, air, ladang) tidak ditumbuhi', () => {
    const a = meadow(12, 4, (x) => (x < 4 ? 'grass' : x < 8 ? 'path' : 'tilled'));
    const within = scatterGrass(a, () => false).filter(inside(a));
    expect(within.length).toBeGreaterThan(0);
    expect(within.every((c) => c.x < 4.6)).toBe(true);
    expect(within.every((c) => c.x < 8 - GRASS.fieldMargin)).toBe(true);
  });

  it('melewati titik terhalang, jalan (sampai bagian yang menjulur ke luar peta), pintu & prop buatan, tapi tumbuh di sekitar pohon', () => {
    const road = obj('road', 0, 8, 20, 3);
    const a = meadow(20, 20, () => 'grass', [
      road,
      obj('door', 2, 2, 1, 1),
      obj('prop', 10, 2, 3, 3, { model: 'bench' }),
      obj('prop', 15, 2, 2, 2, { model: 'tree' }),
    ]);
    const clumps = scatterGrass(a, (x, z) => x > 17 && z > 17);
    const near = (x0: number, z0: number, x1: number, z1: number) =>
      clumps.filter((c) => c.x >= x0 && c.x < x1 && c.z >= z0 && c.z < z1).length;
    expect(near(-10, 8, 30, 11)).toBe(0);
    expect(near(2, 2, 3, 3)).toBe(0);
    expect(near(10, 2, 13, 5)).toBe(0);
    expect(near(15, 2, 17, 4)).toBeGreaterThan(0);
    expect(near(17.2, 17.2, 20, 20)).toBe(0);
  });

  it('ruang dalam tidak berumput', () => {
    expect(scatterGrass({ ...meadow(8, 8), settings: { interior: true } }, () => false)).toEqual([]);
  });

  it('bentuk tiap gerumbul bervariasi dalam batas aturan & berpijak di tanah', () => {
    const a = meadow(24, 24);
    const clumps = scatterGrass(a, () => false).filter(inside(a));
    const heights = clumps.map((c) => c.height);
    expect(Math.max(...heights)).toBeLessThanOrEqual(GRASS.height.tall + 1e-9);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.15);
    expect(new Set(clumps.map((c) => Math.round(c.blades * 10))).size).toBeGreaterThan(3);
    for (const c of clumps) {
      expect(c.width).toBeGreaterThanOrEqual(GRASS.width[0]);
      expect(c.width).toBeLessThanOrEqual(GRASS.width[1]);
      expect(c.blades).toBeGreaterThanOrEqual(GRASS.blades.short);
      expect(c.blades).toBeLessThanOrEqual(1);
      expect(c.y).toBeCloseTo(elevation(a, c.x, c.z), 9);
    }
  });
});

describe('grassWeight & lushAt', () => {
  it('bobot rumput halus di perbatasan petak & nol di ladang', () => {
    const a = meadow(4, 1, (x) => (x < 2 ? 'grass' : 'dirt'));
    expect(grassWeight(a, 0.5, 0.5)).toBe(1);
    expect(grassWeight(a, 2, 0.5)).toBeCloseTo(0.5);
    expect(grassWeight(a, 3.5, 0.5)).toBe(0);
    expect(
      grassWeight(
        meadow(4, 1, (x) => (x === 3 ? 'tilled' : 'grass')),
        2.95,
        0.5,
      ),
    ).toBe(0);
    expect(
      grassWeight(
        meadow(4, 1, (x) => (x === 3 ? 'tilled' : 'grass')),
        2.8,
        0.5,
      ),
    ).toBeGreaterThan(0);
  });

  it('kerimbunan berupa petak alami 0–1 yang berubah pelan', () => {
    const values = Array.from({ length: 200 }, (_, i) => lushAt(i * 0.37, i * 0.21));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.5);
    expect(Math.abs(lushAt(5, 5) - lushAt(5.05, 5))).toBeLessThan(0.05);
  });
});

describe('clearings', () => {
  it('jalan di tepi peta menjulur ke luar peta', () => {
    const rects = clearings(meadow(10, 10, () => 'grass', [obj('road', 0, 4, 10, 2)]));
    expect(rects[0]?.x).toBeLessThan(-30);
    expect((rects[0]?.x ?? 0) + (rects[0]?.w ?? 0)).toBeGreaterThan(40);
  });
});

describe('grassBlocks & kerapatan', () => {
  it('dikelompokkan per blok, urut acak deterministik supaya subset tetap merata', () => {
    const clumps = scatterGrass(meadow(40, 20), () => false);
    const blocks = grassBlocks(clumps);
    expect(blocks.reduce((s, b) => s + b.clumps.length, 0)).toBe(clumps.length);
    for (const b of blocks) {
      const [bx, bz] = b.key.split(',').map(Number);
      expect(b.clumps.every((c) => Math.floor(c.x / GRASS.block) === bx && Math.floor(c.z / GRASS.block) === bz)).toBe(true);
      expect(b.clumps.every((c, i, all) => i === 0 || (all[i - 1]?.rank ?? 0) <= c.rank)).toBe(true);
    }
  });

  it('jumlah tampil mengikuti kerapatan & jarak', () => {
    expect(visibleCount(100, 1)).toBe(100);
    expect(visibleCount(100, 0.4)).toBe(40);
    expect(visibleCount(100, 2)).toBe(100);
    expect(visibleCount(100, 0)).toBe(0);
    expect(distanceKeep(0)).toBe(1);
    expect(distanceKeep(GRASS.lod.far + 5)).toBeCloseTo(GRASS.lod.keep);
    expect(distanceKeep((GRASS.lod.near + GRASS.lod.far) / 2)).toBeLessThan(1);
  });
});

describe('grassSway', () => {
  const root = { x: 3, z: 4 };

  it('angin menggoyang dalam batas & berubah seiring waktu', () => {
    const a = grassSway(root, 0, 0, []);
    const b = grassSway(root, 0, 0.7, []);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.005);
    for (let t = 0; t < 20; t += 0.3) {
      const s = grassSway(root, 1, t, []);
      expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(GRASS.wind.amp + GRASS.wind.gust.amp + 1e-9);
      expect(s.sink).toBe(0);
    }
  });

  it('menyibak menjauhi pemain di dekatnya & kembali tegak saat jauh', () => {
    const calm = grassSway(root, 0, 0, []);
    const near = grassSway(root, 0, 0, [{ x: 3, z: 3.6 }]);
    expect(near.z - calm.z).toBeGreaterThan(0.2);
    expect(near.sink).toBeGreaterThan(0.2);
    const far = grassSway(root, 0, 0, [{ x: 3, z: 3 - GRASS.part.radius }]);
    expect(far).toEqual(calm);
  });
});
