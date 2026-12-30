import { describe, expect, it } from 'vitest';
import { FLOWERS, LILIES, REEDS, ROCKS } from '../../config/world';
import type { AreaData, MapObject } from '../map/logic';
import { flowField } from '../water/flow';
import {
  FLOWER_COLORS,
  cliffFoot,
  decorBlocks,
  flowerColor,
  nearShore,
  obstacle,
  scatterFlowers,
  scatterLilies,
  scatterReeds,
  scatterRocks,
  trodden,
  waterDepth,
} from './decor';
import { heightfieldOf } from '../map/logic';

function area(
  width: number,
  height: number,
  paint: (x: number, y: number) => string,
  level: (x: number, y: number) => number = () => 0,
  objects: MapObject[] = [],
  settings: AreaData['settings'] = {},
): AreaData {
  const terrain: string[] = [];
  const heights: number[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      terrain.push(paint(x, y));
      heights.push(level(x, y));
    }
  return {
    id: 'uji',
    width,
    height,
    terrain,
    heights,
    farmable: terrain.map((t) => t === 'tilled'),
    collisions: [],
    objects,
    spawns: {},
    settings,
  };
}

const decor = (type: string, x: number, y: number, props: MapObject['props'] = {}): MapObject => ({
  id: 9,
  kind: 'decor',
  name: '',
  x,
  y,
  w: 0,
  h: 0,
  props: { type, ...props },
});

const free = () => false;

describe('bunga 3D', () => {
  const flowery = area(16, 16, (x) => (x < 8 ? 'grass_flowers' : x < 12 ? 'grass' : 'tilled'));

  it('hanya tumbuh di tanah berbunga (bukan rumput biasa / ladang), deterministik & beraneka warna', () => {
    const a = scatterFlowers(flowery, free);
    expect(a.length).toBeGreaterThan(40);
    expect(a.every((f) => f.x < 8.2)).toBe(true);
    expect(scatterFlowers(flowery, free)).toEqual(a);
    expect(new Set(a.map((f) => f.color)).size).toBeGreaterThanOrEqual(3);
    expect(a.every((f) => f.height >= FLOWERS.height[0] && f.height <= FLOWERS.height[1])).toBe(true);
  });

  it('tidak tumbuh di titik terhalang, di interior, atau di peta tanpa tanah berbunga', () => {
    expect(scatterFlowers(flowery, (x) => x < 4).every((f) => f.x >= 4)).toBe(true);
    expect(
      scatterFlowers(
        area(
          8,
          8,
          () => 'grass_flowers',
          () => 0,
          [],
          { interior: true },
        ),
        free,
      ),
    ).toEqual([]);
    expect(
      scatterFlowers(
        area(8, 8, () => 'grass'),
        free,
      ),
    ).toEqual([]);
  });

  it('warna mengelompok per petak (bukan acak per tangkai), sebagian kecil campuran', () => {
    let same = 0;
    for (let i = 0; i < 40; i++) if (flowerColor(i * 0.37, 3, 0.9) === flowerColor(i * 0.37 + 0.1, 3.1, 0.9)) same++;
    expect(same).toBeGreaterThan(32);
    const mixed = new Set(Array.from({ length: 20 }, (_, i) => flowerColor(2, 2, (i / 20) * FLOWERS.patch.mix)));
    expect(mixed.size).toBe(FLOWER_COLORS.length);
  });

  it('bunga manual dipasang di mana saja dengan warna & skala pilihan', () => {
    const plain = area(
      8,
      8,
      () => 'grass',
      () => 0,
      [decor('flower', 3, 4, { color: 'ungu', scale: 2 }), decor('flower', 5, 5, { color: 'hitam' })],
    );
    const [a, b] = scatterFlowers(plain, free);
    expect(a).toMatchObject({ x: 3, z: 4, color: 'ungu', size: 2, manual: true });
    expect(FLOWER_COLORS).toContain(b?.color);
  });
});

describe('batu hiasan', () => {
  const cliff = area(
    20,
    12,
    (x) => (x >= 17 ? 'water' : 'grass'),
    (x) => (x >= 10 && x < 17 ? 2 : 0),
  );

  it('berkumpul di kaki tebing, tidak di lereng terjal atau di air', () => {
    const hf = heightfieldOf(cliff);
    const rocks = scatterRocks(cliff, free, { ...ROCKS, meadow: 0 });
    expect(rocks.length).toBeGreaterThan(3);
    expect(rocks.every((r) => r.foot && cliffFoot(hf, r.x, r.z))).toBe(true);
    expect(rocks.every((r) => Math.abs(r.x - 10) < ROCKS.reach + 1.2 || Math.abs(r.x - 17) < ROCKS.reach + 1.2)).toBe(true);
    expect(rocks.every((r) => r.x < 17)).toBe(true);
    expect(rocks.every((r) => r.size >= ROCKS.size.foot[0] && r.size <= ROCKS.size.foot[1])).toBe(true);
  });

  it('padang datar hanya kadang berbatu kecil; batu manual tetap dipasang', () => {
    const flat = area(
      30,
      30,
      () => 'grass',
      () => 0,
      [decor('rock', 4, 4, { scale: 1.5 })],
    );
    const rocks = scatterRocks(flat, free);
    const meadow = rocks.filter((r) => !r.manual);
    expect(meadow.length).toBeLessThan(30 * 30 * 0.05);
    expect(meadow.every((r) => !r.foot && r.size <= ROCKS.size.meadow[1])).toBe(true);
    expect(rocks.find((r) => r.manual)).toMatchObject({ x: 4, z: 4, manual: true });
  });
});

describe('decorBlocks', () => {
  it('mengelompokkan per blok 16 m', () => {
    const blocks = decorBlocks([
      { x: 1, z: 1 },
      { x: 15, z: 2 },
      { x: 17, z: 1 },
    ]);
    expect(blocks.map((b) => [b.key, b.items.length])).toEqual([
      ['0,0', 2],
      ['1,0', 1],
    ]);
  });
});
describe('alang-alang & teratai', () => {
  const inPond = (x: number, y: number) => x >= 6 && x < 16 && y >= 6 && y < 16;
  const pond = (objects: MapObject[] = []) =>
    area(
      22,
      22,
      (x, y) => (inPond(x, y) ? 'water' : 'grass'),
      () => 0,
      objects,
    );
  const dense = { ...REEDS, density: 1, patch: { ...REEDS.patch, cut: 0 } };
  const lush = { ...LILIES, density: 1, patch: { ...LILIES.patch, cut: 0 } };

  it('peta petak: tepi air di sisi darat garis pantai, bukan di dalam kolam atau jauh di darat', () => {
    const a = pond();
    expect(nearShore(a, 5.8, 10)).toBe(true);
    expect(nearShore(a, 6.2, 10)).toBe(false);
    expect(nearShore(a, 11, 11)).toBe(false);
    expect(nearShore(a, 2, 2)).toBe(false);
    expect(waterDepth(a, 2, 2)).toBeNull();
    expect(waterDepth(a, 11, 11)).toBeGreaterThan(0);
  });

  it('alang-alang hanya di pita tepi kolam sisi darat, deterministik, tinggi sesuai aturan', () => {
    const a = pond();
    const reeds = scatterReeds(a, free, dense);
    expect(reeds.length).toBeGreaterThan(30);
    expect(scatterReeds(a, free, dense)).toEqual(reeds);
    const edge = (r: { x: number; z: number }) => Math.min(Math.abs(r.x - 6), Math.abs(r.x - 16), Math.abs(r.z - 6), Math.abs(r.z - 16));
    expect(reeds.every((r) => edge(r) <= REEDS.band + 0.01 && !inPond(r.x, r.z))).toBe(true);
    expect(reeds.every((r) => r.height >= REEDS.height[0] && r.height <= REEDS.height[1])).toBe(true);
    expect(scatterReeds(a, (x) => x < 11, dense).every((r) => r.x >= 11)).toBe(true);
  });

  it('alang-alang tidak tumbuh di jalan setapak atau di depan bangku', () => {
    const bench: MapObject = { id: 1, name: 'bench', kind: 'prop', x: 10, y: 3.1, w: 0, h: 0, props: { model: 'bench' } };
    const a = {
      ...area(
        22,
        22,
        (x, y) => (inPond(x, y) ? 'water' : y === 5 || x === 16 ? 'path' : 'grass'),
        () => 0,
        [bench],
      ),
      collisions: [{ x: 9, y: 2.6, w: 2, h: 1 }],
    };
    const reeds = scatterReeds(a, free, dense);
    expect(reeds.length).toBeGreaterThan(10);
    expect(reeds.some((r) => Math.floor(r.z) === 5 || Math.floor(r.x) === 16)).toBe(false);
    expect(reeds.some((r) => r.x > 9 - REEDS.clear && r.x < 11 + REEDS.clear && r.z < 3.6 + REEDS.clear)).toBe(false);
    expect(trodden(a, 10, 5.5)).toBe(true);
    expect(trodden(a, 3, 10)).toBe(false);
  });

  it('teratai hanya di air tenang yang cukup dalam, jauh dari tepi; air deras tanpa teratai', () => {
    const a = pond();
    const lilies = scatterLilies(a, free, lush);
    expect(lilies.length).toBeGreaterThan(10);
    expect(lilies.every((l) => inPond(l.x - LILIES.margin, l.z) && inPond(l.x + LILIES.margin, l.z))).toBe(true);
    expect(lilies.every((l) => l.size >= LILIES.size[0] && l.size <= LILIES.size[1])).toBe(true);
    expect(lilies.some((l) => l.bloom) && lilies.some((l) => !l.bloom)).toBe(true);
    const field = flowField(a);
    const rushing = { ...field, x: field.x.map(() => 1), z: field.z.map(() => 0) };
    expect(scatterLilies(a, free, lush, rushing)).toEqual([]);
  });

  it('kolam air panas tanpa teratai & alang-alang, kolam biasa tetap punya', () => {
    const spring: MapObject = { id: 1, name: 'spring', kind: 'spring', x: 11, y: 11, w: 0, h: 0, props: { type: 'hot', radius: 12 } };
    const hot = pond([spring]);
    expect(scatterLilies(hot, free, lush)).toEqual([]);
    expect(scatterReeds(hot, free, dense).every((r) => Math.hypot(r.x - 11, r.z - 11) >= 12)).toBe(true);
    expect(scatterLilies(pond(), free, lush).length).toBeGreaterThan(10);
  });

  it('dipasang manual di mana saja; peta interior tanpa alang-alang & teratai', () => {
    const a = pond([decor('reed', 2, 2, { scale: 1.5 }), decor('lily', 10, 10, { bloom: true })]);
    expect(scatterReeds(a, free).find((r) => r.manual)).toMatchObject({ x: 2, z: 2, size: 1.5 });
    expect(scatterLilies(a, free).find((l) => l.manual)).toMatchObject({ x: 10, z: 10, bloom: true });
    const inside = area(
      10,
      10,
      (x) => (x < 5 ? 'water' : 'grass'),
      () => 0,
      [],
      { interior: true },
    );
    expect(scatterReeds(inside, free, dense)).toEqual([]);
    expect(scatterLilies(inside, free, lush)).toEqual([]);
  });

  it('penghalang air hanya dari kotak tabrakan, bukan dari ubin air', () => {
    const a = { collisions: [{ x: 1, y: 1, w: 2, h: 2 }] };
    expect(obstacle(a, 2, 2)).toBe(true);
    expect(obstacle(a, 5, 5)).toBe(false);
  });
});
