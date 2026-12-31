import { describe, expect, it } from 'vitest';
import { flat } from '../map/pages';
import { GROUND_LAYERS, type GroundLayer } from '../../config/ground';
import { BRIDGE, HEIGHT_STEP, HILL, TERRAIN_SHAPE, WATER, WORLD_VECTOR } from '../../config/world';
import { heightAt } from '../map/height';
import { buildWater, steepQuads } from '../map/terrain';
import {
  bakeFlow,
  baseHeight,
  bakeVector,
  cliffness,
  hillLift,
  logicGrid,
  paintAt,
  surfaceOrder,
  plateauLevel,
  riverIssues,
  seaGrid,
  topTwo,
} from './bake';
import { waterfallOf } from '../water/logic';
import { loadBaked, readBaked } from './load';
import { vectorAreaSchema, type VectorArea, type VectorAreaInput, type VectorShape } from './schema';
import { farmAt, kindAt } from '../map/tiles';

const rect = (x: number, z: number, w: number, d: number): [number, number][] => [
  [x, z],
  [x + w, z],
  [x + w, z + d],
  [x, z + d],
];

const spawn = { kind: 'spawn' as const, x: 1, y: 1, props: { id: 'start' } };

const area = (over: Partial<VectorAreaInput> = {}): VectorAreaInput => ({
  id: 'uji',
  width: 30,
  height: 20,
  settings: { relief: 0 },
  shapes: [],
  objects: [spawn],
  ...over,
});

const parsed = (over: Partial<VectorAreaInput> = {}) => vectorAreaSchema.parse(area(over));
const only = (a: VectorArea) => a.shapes.filter((s): s is Extract<VectorShape, { kind: 'plateau' }> => s.kind === 'plateau');
const layer = (name: string) => GROUND_LAYERS.indexOf(name as (typeof GROUND_LAYERS)[number]);

describe('format dunia vektor (zod)', () => {
  it('menolak bentuk/material/id tak dikenal dan menerima area minimal', () => {
    expect(vectorAreaSchema.safeParse(area()).success).toBe(true);
    expect(vectorAreaSchema.safeParse(area({ id: 'Bukan Id' })).success).toBe(false);
    expect(vectorAreaSchema.safeParse({ ...area(), shapes: [{ kind: 'gunung' }] }).success).toBe(false);
    expect(
      vectorAreaSchema.safeParse({ ...area(), shapes: [{ kind: 'path', points: [[0, 0]], width: 2, material: 'path' }] }).success,
    ).toBe(false);
    expect(vectorAreaSchema.safeParse({ ...area(), shapes: [{ kind: 'patch', points: rect(0, 0, 2, 2), material: 'lava' }] }).success).toBe(
      false,
    );
  });
  it('pemanggang melaporkan objek tanpa properti wajib & area tanpa spawn', () => {
    const bad = bakeVector(area({ objects: [{ kind: 'door', x: 2, y: 2, props: { targetArea: 'x' } }] }));
    expect(bad.baked).toBeNull();
    expect(bad.issues.join()).toContain('targetSpawn');
    expect(bad.issues.join()).toContain('spawn');
  });
});

describe('tinggi dari bentuk vektor', () => {
  it('dataran bertepi tebing: puncak utuh sampai tepi poligon, turun curam 0,5 m di luarnya', () => {
    const a = parsed({ shapes: [{ kind: 'plateau', points: rect(10, 5, 8, 8), height: 1, edge: 'cliff' }] });
    expect(plateauLevel(a, 14, 9)).toBe(HEIGHT_STEP);
    expect(plateauLevel(a, 10.01, 9)).toBe(HEIGHT_STEP);
    expect(plateauLevel(a, 9.75, 9)).toBeCloseTo(HEIGHT_STEP / 2);
    expect(plateauLevel(a, 9.4, 9)).toBe(0);
  });
  it('dataran bertepi lereng melandai halus sejauh lebar lereng', () => {
    const a = parsed({ shapes: [{ kind: 'plateau', points: rect(10, 5, 8, 8), height: 1, edge: 'slope' }] });
    const w = WORLD_VECTOR.edge.slope;
    expect(plateauLevel(a, 10 - w / 2, 9)).toBeCloseTo(HEIGHT_STEP / 2);
    expect(plateauLevel(a, 10 - w - 0.1, 9)).toBe(0);
    expect(plateauLevel(a, 10 - w * 0.25, 9)).toBeGreaterThan(plateauLevel(a, 10 - w * 0.75, 9));
  });
  it('tepi campuran: lereng rumput di satu sisi, tebing batu di sisi lain, peralihan halus', () => {
    const a = parsed({
      shapes: [
        {
          kind: 'plateau',
          points: rect(10, 5, 8, 8),
          height: 1,
          edge: 'slope',
          width: 2,
          edges: [{ edge: 'cliff', points: rect(16, 0, 10, 20) }],
        },
      ],
    });
    const [p] = only(a);
    if (!p) return;
    expect(cliffness(p, 8, 9)).toBe(0);
    expect(cliffness(p, 19, 9)).toBe(1);
    expect(plateauLevel(a, 9, 9)).toBeCloseTo(HEIGHT_STEP / 2);
    expect(plateauLevel(a, 18.6, 9)).toBe(0);
    expect(plateauLevel(a, 18.25, 9)).toBeCloseTo(HEIGHT_STEP / 2);
    const north = [10.5, 12, 13.5, 15, 16.5].map((x) => plateauLevel(a, x, 4));
    for (let k = 1; k < north.length; k++) expect(north[k] ?? 0).toBeLessThanOrEqual((north[k - 1] ?? 0) + 1e-9);
  });
  it('dataran bertingkat: tebing atas turun ke tingkat di bawahnya, bukan ke tanah dasar', () => {
    const a = parsed({
      shapes: [
        { kind: 'plateau', points: rect(4, 4, 14, 12), height: 1, edge: 'cliff' },
        { kind: 'plateau', points: rect(8, 7, 6, 6), height: 2, edge: 'cliff' },
      ],
    });
    expect(plateauLevel(a, 11, 10)).toBe(2 * HEIGHT_STEP);
    expect(plateauLevel(a, 7.75, 10)).toBeCloseTo(1.5 * HEIGHT_STEP);
    expect(plateauLevel(a, 6, 10)).toBe(HEIGHT_STEP);
  });
  it('teras potong: diterapkan paling akhir, rata di lereng yang lebih tinggi maupun lebih rendah, dan meredam bukit (P1B-37b2b2b2b1)', () => {
    const hill = { kind: 'hill', x: 15, z: 10, rx: 30, rz: 30, height: 6, flat: 0.5 } as const;
    const shelf = { kind: 'plateau', points: rect(10, 6, 8, 8), height: 2, edge: 'slope', width: 4 } as const;
    const high = { kind: 'plateau', points: rect(0, 0, 14, 20), height: 5, edge: 'slope', width: 6 } as const;
    const total = (a: VectorArea, x: number, z: number) => plateauLevel(a, x, z) + hillLift(a, x, z);
    const plain = parsed({ shapes: [{ ...shelf }, high, hill] });
    const cut = parsed({ shapes: [{ ...shelf, carve: true }, high, hill] });
    expect(total(plain, 11, 10)).toBeCloseTo(11);
    for (const x of [10.5, 14, 17.5]) expect(total(cut, x, 10)).toBeCloseTo(2 * HEIGHT_STEP);
    expect(total(cut, 5.5, 10)).toBeCloseTo(total(plain, 5.5, 10));
    let last = total(cut, 5.5, 10);
    for (let x = 6; x <= 10; x += 0.5) {
      expect(total(cut, x, 10)).toBeLessThanOrEqual(last + 1e-9);
      last = total(cut, x, 10);
    }
  });
  it('tepi campuran boleh punya lebar sendiri: undakan pendek di dalam, lereng panjang di luar', () => {
    const a = parsed({
      shapes: [
        {
          kind: 'plateau',
          points: rect(10, 5, 8, 8),
          height: 2,
          edge: 'slope',
          width: 8,
          edges: [{ edge: 'slope', width: 2, points: rect(16, -5, 14, 30) }],
        },
      ],
    });
    expect(plateauLevel(a, 6, 9)).toBeCloseTo(HEIGHT_STEP);
    expect(plateauLevel(a, 19, 9)).toBeCloseTo(HEIGHT_STEP);
    expect(plateauLevel(a, 20.1, 9)).toBe(0);
  });
  it('kolam: tepian landai ke garis air, dasar sedalam depth di tengah', () => {
    const a = parsed({ shapes: [{ kind: 'pond', points: rect(10, 5, 8, 8) }] });
    expect(baseHeight(a, 14, 9)).toBeCloseTo(-WORLD_VECTOR.pond.depth);
    expect(baseHeight(a, 10, 9)).toBeCloseTo(WATER.surface);
    expect(baseHeight(a, 10 - WORLD_VECTOR.pond.slope - 0.1, 9)).toBe(0);
  });
  it('dasar tetap miring saat melewati garis air supaya tepi air halus, bukan bergerigi (P1B-23b)', () => {
    const a = parsed({ shapes: [{ kind: 'pond', points: rect(10, 5, 8, 8) }] });
    const slope = (x: number) => Math.abs(baseHeight(a, x + 0.05, 9) - baseHeight(a, x - 0.05, 9)) / 0.1;
    expect(slope(10.02)).toBeGreaterThan(0.15);
    expect(slope(9.98)).toBeGreaterThan(0.15);
  });
  it('bukit & lembah vektor', () => {
    const a = parsed({ shapes: [{ kind: 'hill', x: 15, z: 10, rx: 4, rz: 3, height: 1.2 }] });
    expect(hillLift(a, 15, 10)).toBeCloseTo(1.2);
    expect(hillLift(a, 20, 10)).toBe(0);
    expect(hillLift(parsed({ shapes: [{ kind: 'hill', x: 15, z: 10, rx: 4, rz: 3, height: -0.8 }] }), 15, 10)).toBeCloseTo(-0.8);
  });
  it('bukit tidak mengangkat dasar laut: memudar ke nol menuju garis pantai, kolam & sungai tetap (P1B-34a)', () => {
    const hill = { kind: 'hill', x: 15, z: 10, rx: 40, rz: 40, height: 2 } as const;
    const a = parsed({ shapes: [hill, { kind: 'coast', points: rect(-30, -30, 45, 80) }] });
    expect(hillLift(a, 17, 10)).toBe(0);
    expect(hillLift(a, 15, 10)).toBe(0);
    expect(hillLift(a, 15 - HILL.shore - 0.5, 10)).toBeCloseTo(hillLift(parsed({ shapes: [hill] }), 15 - HILL.shore - 0.5, 10));
    expect(hillLift(a, 13, 10)).toBeLessThan(hillLift(a, 5, 10));
    const pond = parsed({ shapes: [hill, { kind: 'pond', points: rect(15, 6, 8, 8) }] });
    expect(hillLift(pond, 19, 10)).toBeCloseTo(hillLift(parsed({ shapes: [hill] }), 19, 10));
  });
});

describe('material (splat) mengikuti bentuk, bukan petak', () => {
  const a = parsed({
    shapes: [
      { kind: 'field', x: 2, y: 2, w: 4, h: 3 },
      {
        kind: 'path',
        points: [
          [0, 10],
          [30, 10],
        ],
        width: 2,
        material: 'path',
      },
      { kind: 'pond', points: rect(18, 2, 6, 5) },
      { kind: 'flowers', density: 0.5 },
    ],
  });
  it('setapak, ladang, tepian pasir & dasar kolam', () => {
    expect(topTwo(paintAt(a, 15, 10))[0]).toBe(layer('path'));
    expect(topTwo(paintAt(a, 4, 3.5))[0]).not.toBe(layer('tilled'));
    expect(logicGrid(a).terrain[3 * a.width + 4]).toBe('tilled');
    expect(topTwo(paintAt(a, 17.2, 4))[0]).toBe(layer('sand'));
    expect(topTwo(paintAt(a, 21, 4.5))[0]).toBe(layer('water'));
  });
  it('tepi setapak memudar halus (dua lapisan berbagi bobot)', () => {
    const [top, second, w] = topTwo(paintAt(a, 15, 11));
    expect([top, second]).toContain(layer('path'));
    expect(top).not.toBe(second);
    expect(w).toBeGreaterThan(0);
    expect(w).toBeLessThan(255);
  });
  it('zona bunga menyebar bunga sebagian (deterministik)', () => {
    const tops = Array.from({ length: 200 }, (_, i) => topTwo(paintAt(a, (i % 20) + 5.3, Math.floor(i / 20) + 11.7))[0]);
    expect(tops.filter((t) => t === layer('grass_flowers')).length).toBeGreaterThan(10);
    expect(tops.filter((t) => t === layer('grass')).length).toBeGreaterThan(10);
    expect(topTwo(paintAt(a, 7.3, 13.1))).toEqual(topTwo(paintAt(a, 7.3, 13.1)));
  });
  it('grid logika 1 m: air, ladang bisa ditanami, tingkat dataran', () => {
    const b = parsed({
      shapes: [
        { kind: 'field', x: 2, y: 2, w: 4, h: 3 },
        { kind: 'pond', points: rect(18, 2, 6, 5) },
        { kind: 'plateau', points: rect(4, 12, 6, 5), height: 2, edge: 'cliff' },
      ],
    });
    const g = logicGrid(b);
    const at = (x: number, y: number) => y * 30 + x;
    expect(kindAt(g.terrain, at(20, 4))).toBe('water');
    expect(kindAt(g.terrain, at(3, 3))).toBe('tilled');
    expect(g.farmable[at(3, 3)]).toBe(true);
    expect(g.farmable[at(10, 3)]).toBe(false);
    expect(g.heights[at(6, 14)]).toBe(2);
    expect(g.heights[at(12, 14)]).toBe(0);
  });
});

describe('jalan tanah tidak memotong aspal (P1B-12)', () => {
  const road = (material: GroundLayer, points: [number, number][], width: number) => ({ kind: 'path' as const, points, width, material });
  const junction = parsed({
    shapes: [
      road(
        'asphalt',
        [
          [0, 10],
          [30, 10],
        ],
        4,
      ),
      road(
        'path',
        [
          [15, 10],
          [15, 20],
        ],
        2,
      ),
      { kind: 'patch', points: rect(22, 0, 6, 6), material: 'paving' },
      road(
        'dirt',
        [
          [25, 3],
          [25, 9],
        ],
        1.5,
      ),
    ],
  });
  it('setapak yang berawal di tengah aspal berhenti di tepi aspal', () => {
    expect(topTwo(paintAt(junction, 15, 10))[0]).toBe(layer('asphalt'));
    expect(topTwo(paintAt(junction, 15, 11.5))[0]).toBe(layer('asphalt'));
    expect(topTwo(paintAt(junction, 15, 14))[0]).toBe(layer('path'));
    expect(logicGrid(junction).terrain[10 * junction.width + 15]).toBe('asphalt');
  });
  it('permukaan keras (paving, batu, lantai kayu) selalu di atas tanah, apa pun urutan datanya', () => {
    expect(topTwo(paintAt(junction, 25, 3))[0]).toBe(layer('paving'));
    expect(topTwo(paintAt(junction, 25, 7.5))[0]).toBe(layer('dirt'));
    expect(surfaceOrder(junction).map((s) => s.material)).toEqual(['path', 'dirt', 'paving', 'asphalt']);
  });
  it('tanah di atas tanah tetap mengikuti urutan data', () => {
    const soft = parsed({
      shapes: [
        { kind: 'patch', points: rect(2, 2, 10, 10), material: 'dirt' },
        road(
          'path',
          [
            [0, 7],
            [14, 7],
          ],
          2,
        ),
      ],
    });
    expect(topTwo(paintAt(soft, 7, 7))[0]).toBe(layer('path'));
    expect(surfaceOrder(soft)).toBe(surfaceOrder(soft));
  });
});

describe('pemanggang → hasil panggang → dimuat lagi', () => {
  const source = area({
    width: 70,
    height: 12,
    settings: {},
    shapes: [
      { kind: 'plateau', points: rect(30, 2, 10, 6), height: 1, edge: 'cliff' },
      {
        kind: 'path',
        points: [
          [0, 10],
          [70, 10],
        ],
        width: 1.5,
        material: 'path',
      },
      { kind: 'field', x: 50, y: 2, w: 6, h: 4 },
      { kind: 'pond', points: rect(5, 2, 8, 5) },
      { kind: 'hill', x: 62, z: 6, rx: 4, rz: 4, height: 1 },
    ],
    collisions: [{ x: 20, y: 3, w: 2, h: 2 }],
  });
  const { baked, issues } = bakeVector(source);
  it('dipotong per chunk 64 m & bisa jadi JSON', () => {
    expect(issues).toEqual([]);
    expect(baked?.chunks.map((c) => [c.cx, c.cz])).toEqual([
      [0, 0],
      [1, 0],
    ]);
    expect(baked?.chunks[0]?.cols).toBe(WORLD_VECTOR.chunk / 0.5);
    expect(baked?.chunks[1]?.cols).toBe((70 - WORLD_VECTOR.chunk) / 0.5);
  });
  const { loaded } = loadBaked(JSON.parse(JSON.stringify(baked)));
  it('dimuat utuh: heightfield, splat & grid logika sama, sambungan chunk mulus', () => {
    expect(loaded).not.toBeNull();
    if (!loaded) return;
    expect(loaded.field.cols).toBe(140);
    expect(loaded.field.rows).toBe(24);
    const { large, small } = TERRAIN_SHAPE.relief;
    expect(Math.abs(heightAt(loaded.field, 35, 5) - HEIGHT_STEP)).toBeLessThanOrEqual(large.amp + small.amp);
    expect(loaded.area.heights[5 * 70 + 35]).toBe(1);
    expect(heightAt(loaded.field, 9, 4.5)).toBeCloseTo(-WORLD_VECTOR.pond.depth);
    expect(heightAt(loaded.field, 62, 6)).toBeGreaterThan(0.9);
    const seam = [63.75, 64, 64.25].map((x) => heightAt(loaded.field, x, 9.3));
    expect(Math.abs((seam[0] ?? 0) - (seam[1] ?? 0)) + Math.abs((seam[1] ?? 0) - (seam[2] ?? 0))).toBeLessThan(0.2);
    expect(flat(loaded.splat).length).toBe(141 * 25 * 3);
    expect(kindAt(loaded.area.terrain, 2 * 70 + 52)).toBe('tilled');
    expect(farmAt(loaded.area.farmable, 2 * 70 + 52)).toBe(true);
    expect(kindAt(loaded.area.terrain, 4 * 70 + 8)).toBe('water');
    expect(loaded.area.heights[4 * 70 + 35]).toBe(1);
    expect(loaded.area.spawns.start).toEqual({ x: 1, y: 1 });
    expect(loaded.area.collisions).toEqual([{ x: 20, y: 3, w: 2, h: 2 }]);
  });
  it('gelombang alami tetap ada, tapi ladang, jalan aspal & tapak tabrakan rata', () => {
    if (!loaded) return;
    expect(heightAt(loaded.field, 53, 4)).toBe(0);
    expect(heightAt(loaded.field, 21, 4)).toBe(0);
    const open = Array.from({ length: 20 }, (_, i) => heightAt(loaded.field, 15 + i * 0.7, 8.2));
    expect(Math.max(...open) - Math.min(...open)).toBeGreaterThan(0.01);
  });
  it('tepi tebing jadi sub-petak curam (batu), lereng landai tidak', () => {
    if (!loaded) return;
    expect([...steepQuads(loaded.field)].some((v) => v === 1)).toBe(true);
    const gentle = bakeVector(area({ shapes: [{ kind: 'plateau', points: rect(10, 5, 8, 8), height: 1, edge: 'slope' }] }));
    const field = loadBaked(gentle.baked).loaded?.field;
    expect(field && [...steepQuads(field)].every((v) => v === 0)).toBe(true);
  });
  it('lereng curam per wilayah chunk sama persis dengan hitungan seluruh peta di dalam wilayah itu (P0-17)', () => {
    if (!loaded) return;
    const hf = loaded.field;
    const full = steepQuads(hf);
    const span = { i0: 10, j0: 4, i1: Math.min(hf.cols, 70), j1: Math.min(hf.rows, 30) };
    const part = steepQuads(hf, span);
    for (let j = 0; j < hf.rows; j++)
      for (let i = 0; i < hf.cols; i++) {
        const within = i >= span.i0 && i < span.i1 && j >= span.j0 && j < span.j1;
        expect(part[j * hf.cols + i]).toBe(within ? full[j * hf.cols + i] : 0);
      }
    expect([...part].some((v) => v === 1)).toBe(true);
  });
  it('hasil panggang rusak ditolak', () => {
    expect(loadBaked({ ...baked, version: 2 }).loaded).toBeNull();
    expect(loadBaked({ ...baked, grid: { ...baked?.grid, terrain: btoa('ab') } }).issues.join()).toContain('grid logika');
  });
});

describe('sungai vektor (P1B-05a)', () => {
  const river = {
    kind: 'river' as const,
    points: [
      [-1, 4, 2, 0.3],
      [12, 4, 2, 0.3],
      [18, 10, 3, 0.8],
      [18, 21, 3, 0.8],
    ] as [number, number, number, number][],
  };
  const src = parsed({ shapes: [river, { kind: 'pond', points: rect(22, 2, 6, 6) }] });

  it('alur bertepian landai: dasar sedalam kedalaman titik terdekat, tepian kembali ke tanah', () => {
    expect(baseHeight(src, 5, 4)).toBeCloseTo(-0.3, 1);
    expect(baseHeight(src, 18, 16)).toBeCloseTo(-0.8, 1);
    expect(baseHeight(src, 5, 4 + 1 + WORLD_VECTOR.pond.slope + 0.1)).toBe(0);
    expect(baseHeight(src, 5, 5.5)).toBeLessThan(0);
    expect(baseHeight(src, 5, 5.5)).toBeGreaterThan(-0.3);
  });

  it('splat: air di alur, tepian pasir tipis, rumput sedikit di luarnya; grid logika air mengikuti lebar', () => {
    const [top] = topTwo(paintAt(src, 5, 4));
    expect(top).toBe(layer('water'));
    expect(topTwo(paintAt(src, 5, 5.2))[0]).toBe(layer('sand'));
    expect(topTwo(paintAt(src, 5, 7))[0]).toBe(layer('grass'));
    const grid = logicGrid(src);
    const at = (x: number, y: number) => kindAt(grid.terrain, y * 30 + x);
    expect(at(5, 4)).toBe('water');
    expect(at(5, 6)).not.toBe('water');
    expect([16, 17, 18, 19].filter((x) => at(x, 15) === 'water').length).toBeGreaterThanOrEqual(3);
  });

  it('arus per petak mengikuti kelokan (timur lalu selatan), kolam tetap tenang', () => {
    const grid = logicGrid(src);
    const flow = bakeFlow(src, grid.terrain);
    const f = (x: number, y: number) => [(flow[(y * 30 + x) * 2] ?? 0) / 64, (flow[(y * 30 + x) * 2 + 1] ?? 0) / 64];
    const [ex = 0, ez = 0] = f(5, 4);
    expect(ex).toBeCloseTo(WATER.flow.speed, 1);
    expect(Math.abs(ez)).toBeLessThan(0.1);
    const [sx = 0, sz = 0] = f(18, 15);
    expect(sz).toBeCloseTo(WATER.flow.speed, 1);
    expect(Math.abs(sx)).toBeLessThan(0.1);
    const [tx = 0, tz = 0] = f(15, 6);
    expect(tx).toBeGreaterThan(0.2);
    expect(tz).toBeGreaterThan(0.2);
    expect(f(25, 5)).toEqual([0, 0]);
  });

  it('sungai tidak boleh buntu: hilir wajib sampai tepi peta, kolam/danau, atau sungai lain', () => {
    expect(bakeVector(area({ shapes: [river] })).issues).toEqual([]);
    const dead = {
      kind: 'river' as const,
      points: [
        [2, 12],
        [9, 13],
      ] as [number, number][],
    };
    expect(bakeVector(area({ shapes: [dead] })).issues.join()).toContain('buntu');
    const toPond = {
      kind: 'river' as const,
      points: [
        [2, 12],
        [24, 5],
      ] as [number, number][],
    };
    const spring = { kind: 'pond' as const, points: rect(0.5, 10, 3, 5), spring: true };
    const lake = { kind: 'pond' as const, points: rect(22, 2, 6, 6) };
    expect(riverIssues(parsed({ shapes: [toPond, lake, spring] }))).toEqual([]);
    expect(riverIssues(parsed({ shapes: [toPond, lake] })).join()).toContain('muncul begitu saja');
    expect(riverIssues(parsed({ shapes: [toPond, lake, { ...spring, spring: false }] })).join()).toContain('muncul begitu saja');
    const tributary = {
      kind: 'river' as const,
      points: [
        [0, 14],
        [18, 14],
      ] as [number, number][],
    };
    expect(riverIssues(parsed({ shapes: [river, tributary] }))).toEqual([]);
  });

  it('arus dipanggang & dimuat lagi; hasil panggang tanpa arus ditolak', () => {
    const { baked } = bakeVector(area({ shapes: [river] }));
    const { loaded } = loadBaked(JSON.parse(JSON.stringify(baked)));
    expect(loaded?.flow.length).toBe(30 * 20 * 2);
    expect((loaded?.flow[(4 * 30 + 5) * 2] ?? 0) / WORLD_VECTOR.river.flowScale).toBeCloseTo(WATER.flow.speed, 1);
    expect(loadBaked({ ...baked, grid: { ...baked?.grid, flow: btoa('ab') } }).issues.join()).toContain('arus');
  });
});

describe('jembatan otomatis di jalan yang memotong sungai (P1B-05c1)', () => {
  const river = {
    kind: 'river' as const,
    points: [
      [10, -1],
      [10, 21],
    ] as [number, number][],
    width: 3,
    depth: 0.7,
  };
  const road = (material: 'path' | 'asphalt', z = 8) => ({
    kind: 'path' as const,
    points: [
      [0, z],
      [30, z],
    ] as [number, number][],
    width: 2,
    material,
  });

  it('jalan tanah memotong sungai → jembatan kayu selebar jalan + pendaratan, lengkap dengan pagar tabrakan', () => {
    const { baked, issues } = bakeVector(area({ shapes: [river, road('path')] }));
    expect(issues).toEqual([]);
    const bridges = baked?.objects.filter((o) => o.kind === 'bridge') ?? [];
    expect(bridges).toHaveLength(1);
    const [b] = bridges;
    expect(b?.props).toMatchObject({ style: 'wood', auto: true, rails: true, width: 2 });
    expect(Math.abs(Math.sin(Number(b?.props.angle)))).toBeLessThan(1e-9);
    expect(b?.x).toBeLessThan(8.5 - BRIDGE.landing + 0.3);
    expect((b?.x ?? 0) + (b?.w ?? 0)).toBeGreaterThan(11.5 + BRIDGE.landing - 0.3);
    expect(b?.y).toBeCloseTo(7);
    expect(b?.h).toBeCloseTo(2);
    expect(baked?.collisions).toEqual([]);
  });

  it('jalan aspal → jembatan beton; jembatan manual di tempat itu tidak digandakan; jalan tanpa sungai tanpa jembatan', () => {
    const concrete = bakeVector(area({ shapes: [river, road('asphalt')] })).baked;
    expect(concrete?.objects.find((o) => o.kind === 'bridge')?.props.style).toBe('concrete');
    const manual = bakeVector(
      area({
        shapes: [river, road('path')],
        objects: [spawn, { kind: 'bridge', x: 7.5, y: 7, w: 5, h: 2, props: { style: 'wood' } }],
      }),
    ).baked;
    expect(manual?.objects.filter((o) => o.kind === 'bridge')).toHaveLength(1);
    const dry = bakeVector(area({ shapes: [road('path')] })).baked;
    expect(dry?.objects.filter((o) => o.kind === 'bridge')).toHaveLength(0);
  });
});

describe('curug otomatis di sungai yang turun lewat tebing (P1B-05c2)', () => {
  const stream = {
    kind: 'river' as const,
    points: [
      [31, 6],
      [20, 6],
      [3, 6],
      [-1, 6],
    ] as [number, number][],
    width: 2,
    depth: 0.4,
  };
  const plateau = (edge: 'cliff' | 'slope') => ({ kind: 'plateau' as const, points: rect(18, -2, 14, 24), height: 1, edge });

  it('tebing: satu curug di batas tingkat, searah aliran & selebar sungai, dipakai sistem curug lama', () => {
    const { baked, issues } = bakeVector(area({ shapes: [plateau('cliff'), stream] }));
    expect(issues).toEqual([]);
    const falls = baked?.objects.filter((o) => o.kind === 'waterfall') ?? [];
    expect(falls).toHaveLength(1);
    const [fall] = falls;
    expect(fall?.props).toMatchObject({ dir: 'w', auto: true });
    expect(fall?.x).toBe(18);
    expect(fall?.h).toBeCloseTo(2, 1);
    const loaded = readBaked(JSON.parse(JSON.stringify(baked))).area;
    expect(loaded && fall && waterfallOf(loaded, fall)).toMatchObject({ dir: 'w', top: expect.any(Number) as number });
  });

  it('permukaan air dataran atas tidak menjalar melayang ke tanah rendah di bawah tebing', () => {
    const loaded = readBaked(bakeVector(area({ shapes: [plateau('cliff'), stream] })).baked).area;
    if (!loaded) throw new Error('area uji gagal dimuat');
    const water = buildWater(loaded);
    for (let v = 0; v < water.positions.length / 3; v++) {
      const y = water.positions[v * 3 + 1] ?? 0;
      if (y < 0.5) continue;
      const x = Math.min(29, Math.floor((water.positions[v * 3] ?? 0) - 1e-6));
      const z = Math.min(19, Math.floor((water.positions[v * 3 + 2] ?? 0) - 1e-6));
      expect(Math.max(loaded.heights[z * 30 + x] ?? 0, loaded.heights[z * 30 + x + 1] ?? 0)).toBe(1);
    }
  });

  it('sungai yang turun tingkat lewat lereng ditolak (air akan melayang/tenggelam)', () => {
    const { baked, issues } = bakeVector(area({ shapes: [plateau('slope'), stream] }));
    expect(baked).toBeNull();
    expect(issues.join()).toContain('lewat lereng');
  });
});

describe('pantai & laut sebagai batas pulau (P1B-09a)', () => {
  const land = { kind: 'coast' as const, points: rect(6, 4, 18, 12) };
  const sea = parsed({ shapes: [land] });

  it('di luar garis pantai jadi laut yang makin dalam, di dalamnya darat berpasir di tepi', () => {
    const grid = logicGrid(sea);
    const at = (x: number, z: number) => kindAt(grid.terrain, z * sea.width + x);
    expect(at(1, 1)).toBe('water');
    expect(at(28, 18)).toBe('water');
    expect(at(15, 10)).not.toBe('water');
    expect(at(7, 10)).toBe('sand');
    expect(baseHeight(sea, 0.5, 0.5)).toBeLessThan(baseHeight(sea, 5.5, 10));
    expect(baseHeight(sea, 5.5, 10)).toBeLessThan(0);
    expect(baseHeight(sea, 15, 10)).toBeCloseTo(0, 5);
  });

  it('laut dangkal melandai sepanjang shelf sebelum sedalam depth', () => {
    const deep = parsed({ shapes: [{ ...land, shelf: 2, depth: 3 }] });
    expect(baseHeight(deep, 1, 10)).toBeCloseTo(-3, 5);
    expect(baseHeight(sea, 1, 10)).toBeGreaterThan(-WORLD_VECTOR.coast.depth);
  });

  it('sungai boleh bermuara ke laut', () => {
    const toSea = {
      kind: 'river' as const,
      points: [
        [14, 8],
        [14, 18],
      ] as [number, number][],
    };
    const spring = { kind: 'pond' as const, points: rect(12, 6, 4, 3), spring: true };
    expect(riverIssues(parsed({ shapes: [{ ...land, points: rect(2, 2, 26, 12) }, spring, toSea] }))).toEqual([]);
    expect(riverIssues(parsed({ shapes: [{ ...land, points: rect(2, 2, 26, 17) }, spring, toSea] })).join()).toContain('buntu');
  });
});

describe('petak laut, muara & tanda area berlaut (P1B-09c1)', () => {
  const land = { kind: 'coast' as const, points: rect(6, 4, 18, 12) };
  const pond = { kind: 'pond' as const, points: rect(12, 7, 5, 5) };
  const a = parsed({ shapes: [land, pond] });
  const grid = logicGrid(a);
  const sea = seaGrid(a, grid.terrain);
  const at = (x: number, z: number) => sea[z * a.width + x] ?? -1;

  it('petak laut menyimpan jarak dari garis pantai (m), darat & kolam di darat 0', () => {
    expect(at(5, 10)).toBe(1);
    expect(at(1, 10)).toBeGreaterThan(at(4, 10));
    expect(at(1, 10)).toBeGreaterThanOrEqual(4);
    expect(kindAt(grid.terrain, 9 * a.width + 14)).toBe('water');
    expect(at(14, 9)).toBe(0);
    expect(at(20, 10)).toBe(0);
    expect(seaGrid(parsed(), logicGrid(parsed()).terrain).every((v) => v === 0)).toBe(true);
  });

  it('area berpantai ditandai settings.sea & grid laut ikut terpanggang dan terbaca', () => {
    const { baked } = bakeVector(a);
    expect(baked?.settings.sea).toBe(true);
    expect(bakeVector(parsed()).baked?.settings.sea).toBeUndefined();
    const read = readBaked(baked).area;
    expect(read?.sea?.length).toBe(a.width * a.height);
    expect(read?.sea?.[10 * a.width + 5]).toBe(1);
  });

  it('arus sungai memudar setelah masuk laut, tidak jadi kanal lurus sampai tepi peta', () => {
    const river = {
      kind: 'river' as const,
      points: [
        [14, 6],
        [14, 20],
      ] as [number, number][],
    };
    const b = parsed({ shapes: [{ ...land, points: rect(2, 2, 26, 10) }, river] });
    const flow = bakeFlow(b, logicGrid(b).terrain);
    const speed = (x: number, z: number) => Math.hypot(flow[(z * b.width + x) * 2] ?? 0, flow[(z * b.width + x) * 2 + 1] ?? 0);
    expect(speed(14, 8)).toBeGreaterThan(0);
    expect(speed(14, 13)).toBeLessThan(speed(14, 8));
    expect(speed(14, 18)).toBe(0);
  });
});
