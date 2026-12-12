import { describe, expect, it } from 'vitest';
import { GRASS } from '../../config/world';
import type { AreaData, MapObject } from '../map/logic';
import { clearings, distanceKeep, farKeep, grassSway, layerWeight, visibleCount } from './grass';

const grassy = (a: AreaData, x: number, z: number) => layerWeight(a, x, z, new Set<number>(), new Set(['grass', 'grass_flowers']));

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

describe('layerWeight', () => {
  it('bobot lapisan halus di perbatasan petak & nol di ladang', () => {
    const a = meadow(4, 1, (x) => (x < 2 ? 'grass' : 'dirt'));
    expect(grassy(a, 0.5, 0.5)).toBe(1);
    expect(grassy(a, 2, 0.5)).toBeCloseTo(0.5);
    expect(grassy(a, 3.5, 0.5)).toBe(0);
    expect(
      grassy(
        meadow(4, 1, (x) => (x === 3 ? 'tilled' : 'grass')),
        2.95,
        0.5,
      ),
    ).toBe(0);
    expect(
      grassy(
        meadow(4, 1, (x) => (x === 3 ? 'tilled' : 'grass')),
        2.8,
        0.5,
      ),
    ).toBeGreaterThan(0);
  });
});

describe('clearings', () => {
  it('jalan di tepi peta menjulur ke luar peta', () => {
    const rects = clearings(meadow(10, 10, () => 'grass', [obj('road', 0, 4, 10, 2)]));
    expect(rects[0]?.x).toBeLessThan(-30);
    expect((rects[0]?.x ?? 0) + (rects[0]?.w ?? 0)).toBeGreaterThan(40);
  });
});

describe('kerapatan hiasan', () => {
  it('jumlah tampil mengikuti kerapatan & jarak', () => {
    expect(visibleCount(100, 1)).toBe(100);
    expect(visibleCount(100, 0.4)).toBe(40);
    expect(visibleCount(100, 2)).toBe(100);
    expect(visibleCount(100, 0)).toBe(0);
    expect(distanceKeep(0)).toBe(1);
    expect(distanceKeep(GRASS.lod.far + 5)).toBeCloseTo(GRASS.lod.keep);
    expect(distanceKeep((GRASS.lod.near + GRASS.lod.far) / 2)).toBeLessThan(1);
  });

  it('penyelamat kualitas hanya menipiskan hiasan jauh, dekat pemain tetap penuh', () => {
    expect(farKeep(0, 0.6)).toBe(1);
    expect(farKeep(GRASS.lod.near, 0.6)).toBe(1);
    expect(farKeep(GRASS.lod.far + 5, 0.6)).toBeCloseTo(0.6);
    expect(farKeep(GRASS.lod.far + 5, 1)).toBe(1);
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
