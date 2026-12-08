import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HEIGHT_STEP, TERRAIN_SHAPE, WATER, WATER_DEPTH, WORLD_EDGE, WORLD_SKIRT } from '../../config/world';
import { layerIndex } from './blend';
import { heightAt } from './height';
import { heightfieldOf, parseArea, type AreaData, type MapObject } from './logic';
import { buildSkirt, edgeLines, edgeShape } from './skirt';
import { buildTerrain } from './terrain';
import { readBaked } from '../vector/load';

const outdoor = (w: number, h: number, over: Partial<AreaData> = {}): AreaData => ({
  id: 'tepi',
  width: w,
  height: h,
  terrain: new Array<string>(w * h).fill('grass'),
  heights: new Array<number>(w * h).fill(0),
  farmable: new Array<boolean>(w * h).fill(false),
  collisions: [],
  objects: [],
  spawns: { start: { x: 1, y: 1 } },
  tileset: { image: '', columns: 1, rows: 1, terrainTiles: {} },
  settings: {},
  ...over,
});

const vertsOf = (mesh: ReturnType<typeof buildSkirt>) =>
  Array.from({ length: mesh.positions.length / 3 }, (_, v) => ({
    x: mesh.positions[v * 3] ?? 0,
    y: mesh.positions[v * 3 + 1] ?? 0,
    z: mesh.positions[v * 3 + 2] ?? 0,
  }));

describe('pinggir peta menyatu (P1B-04b)', () => {
  it('garis grid: rapat 0,5 m di samping peta, makin jarang ke luar, berakhir di WORLD_SKIRT', () => {
    const { xs, zs } = edgeLines(4, 3, TERRAIN_SHAPE.cell);
    expect(xs[0]).toBe(-WORLD_SKIRT);
    expect(xs.at(-1)).toBe(4 + WORLD_SKIRT);
    expect(zs.at(-1)).toBe(3 + WORLD_SKIRT);
    expect(WORLD_EDGE.rings.at(-1)).toBe(WORLD_SKIRT);
    expect(xs.filter((x) => x >= 0 && x <= 4)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]);
  });
  it('menutup cincin di luar peta tepat sekali (tanpa celah/tumpang)', () => {
    const area = outdoor(6, 5);
    const mesh = buildSkirt(area);
    let total = 0;
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => (mesh.indices[t + k] ?? 0) * 3);
      const p = (i: number | undefined, o: number) => mesh.positions[(i ?? 0) + o] ?? 0;
      total += Math.abs((p(b, 0) - p(a, 0)) * (p(c, 2) - p(a, 2)) - (p(b, 2) - p(a, 2)) * (p(c, 0) - p(a, 0))) / 2;
    }
    expect(total).toBeCloseTo((6 + 2 * WORLD_SKIRT) * (5 + 2 * WORLD_SKIRT) - 30, 3);
  });
  it('tepat menyambung dengan tepi medan (tinggi & posisi sama persis di garis batas)', () => {
    const heights = new Array<number>(48).fill(0);
    for (let x = 0; x < 3; x++) heights[x] = 1;
    const area = outdoor(8, 6, { heights });
    const hf = heightfieldOf(area);
    const border = vertsOf(buildSkirt(area)).filter((v) => v.z === 0 && v.x >= 0 && v.x <= 8);
    expect(border.length).toBeGreaterThan(0);
    for (const v of border) expect(v.y).toBe(heightAt(hf, v.x, v.z));
    const terrain = buildTerrain(area);
    const edge = new Set(
      vertsOf(terrain)
        .filter((v) => v.z === 0)
        .map((v) => `${String(v.x)}:${String(v.y)}`),
    );
    for (const v of border) expect(edge.has(`${String(v.x)}:${String(v.y)}`)).toBe(true);
  });
  it('dataran tinggi di tepi diteruskan ke luar (tanpa dinding tegak ke langit)', () => {
    const heights = new Array<number>(48).fill(0);
    for (let x = 0; x < 3; x++) heights[x] = 1;
    const shape = edgeShape(outdoor(8, 6, { heights }));
    expect(shape.height(1, -0.5)).toBeGreaterThan(HEIGHT_STEP - 0.05);
    expect(shape.height(6, -0.5)).toBeLessThan(0.3);
  });
  it('sungai keluar peta: alur tetap di dasar sepanjang skirt, tepiannya di atas air', () => {
    const terrain = new Array<string>(48).fill('grass');
    for (let y = 0; y < 6; y++) terrain[y * 8 + 3] = 'water';
    for (let y = 0; y < 6; y++) terrain[y * 8 + 4] = 'water';
    const shape = edgeShape(outdoor(8, 6, { terrain }));
    for (const z of [-0.5, -3, -12, -WORLD_SKIRT]) {
      expect(shape.height(4, z)).toBeCloseTo(-WATER_DEPTH);
      expect(shape.surface(4, z)).toBe(WATER.surface);
    }
    expect(shape.height(1, -0.5)).toBeGreaterThan(WATER.surface);
    expect(shape.height(0.5, -WORLD_SKIRT)).toBeGreaterThan(WATER.surface);
  });
  it('mata air di dataran tinggi: di luar peta tanah naik ke permukaan, bukan parit kosong', () => {
    const terrain = new Array<string>(48).fill('grass');
    const heights = new Array<number>(48).fill(1);
    terrain[4] = 'water';
    const shape = edgeShape(outdoor(8, 6, { terrain, heights }));
    expect(shape.height(4.5, 0)).toBeLessThan(HEIGHT_STEP);
    expect(shape.height(4.5, -WORLD_EDGE.spring)).toBeGreaterThan(HEIGHT_STEP - 0.05);
    expect(shape.surface(4.5, -2)).toBeNull();
    const mesh = buildSkirt(outdoor(8, 6, { terrain, heights }));
    expect(mesh.layers).not.toContain(layerIndex('water'));
  });
  it('jalan & pintu keluar tetap rata ke luar, tanah lain naik jadi perbukitan di kejauhan', () => {
    const road: MapObject = { id: 1, kind: 'road', name: 'jalan', x: 3, y: 0, w: 2, h: 6, props: {} };
    const shape = edgeShape(outdoor(30, 6, { objects: [road] }));
    for (const z of [-1, -10, -WORLD_SKIRT]) expect(Math.abs(shape.height(4, z))).toBeLessThan(0.02);
    const far = [10, 15, 20, 25].map((x) => shape.height(x, -WORLD_SKIRT));
    expect(Math.max(...far)).toBeGreaterThan(1);
    expect(Math.min(...[10, 15, 20, 25].map((x) => shape.height(x, -1)))).toBeGreaterThan(-0.5);
  });
  it('vertex skirt memakai lapisan tanah tepi lalu memudar ke rumput', () => {
    const terrain = new Array<string>(48).fill('sand');
    const mesh = buildSkirt(outdoor(8, 6, { terrain }));
    const near = mesh.weights.filter((_, i) => i % 4 === 0);
    expect(Math.max(...near)).toBeCloseTo(1);
    expect(Math.min(...near)).toBeCloseTo(0);
  });
});

describe('anggaran performa medan (P1B-04b)', () => {
  const { areas: ids, vector } = JSON.parse(readFileSync('public/assets/maps/index.json', 'utf8')) as { areas: string[]; vector: string[] };
  const streamed = (id: string) =>
    vector.includes(id) &&
    (JSON.parse(readFileSync(`public/assets/world/${id}.json`, 'utf8')) as { settings: { stream?: boolean } }).settings.stream === true;
  it.each(ids.filter((id) => !streamed(id)))('peta %s: medan + skirt di bawah anggaran segitiga', (id) => {
    const { area } = vector.includes(id)
      ? readBaked(JSON.parse(readFileSync(`public/assets/world/${id}.json`, 'utf8')))
      : parseArea(id, JSON.parse(readFileSync(`public/assets/maps/${id}.tmj`, 'utf8')));
    expect(area).not.toBeNull();
    if (!area) return;
    const triangles = buildTerrain(area).indices.length / 3 + (area.settings.interior === true ? 0 : buildSkirt(area).indices.length / 3);
    expect(triangles).toBeLessThanOrEqual(TERRAIN_SHAPE.budget.triangles);
  });
});
