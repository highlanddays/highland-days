import { describe, expect, it } from 'vitest';
import { FLOWERS, ROCKS } from '../../config/world';
import type { AreaData, MapObject } from '../map/logic';
import { FLOWER_COLORS, cliffFoot, decorBlocks, flowerColor, scatterFlowers, scatterRocks } from './decor';
import { heightfieldOf } from '../map/logic';

const tileset = { image: 'x.png', columns: 4, rows: 2, terrainTiles: {} };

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
    tileset,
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
