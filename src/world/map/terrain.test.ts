import { describe, expect, it } from 'vitest';
import { HEIGHT_STEP, TERRAIN_LOOK, TERRAIN_SHAPE, WATER, WATER_DEPTH } from '../../config/world';
import { cornerHill, elevation, heightfieldOf, hillAt, hillShape, type MapObject } from './logic';
import { heightAt } from './height';
import { buildTerrain, buildWater, rockPoint, shoreShade, splatBlend, shoreSurface, tileHash, withLayer } from './terrain';
import { layerIndex } from './blend';

const area = (terrain: string[], heights: number[], width = terrain.length, height = 1, objects: MapObject[] = []) => ({
  width,
  height,
  terrain,
  heights,
  objects,
});
const normalsOf = (mesh: ReturnType<typeof buildTerrain>) =>
  Array.from({ length: mesh.normals.length / 12 }, (_, q) => mesh.normals.slice(q * 12, q * 12 + 3).map((v) => Math.round(v) + 0));

describe('elevation', () => {
  it('ketinggian × HEIGHT_STEP, air lebih rendah, di luar peta dijepit ke tepi', () => {
    const a = area(['grass', 'water', 'grass'], [0, 0, 2]);
    expect(elevation(a, 0.5, 0.5)).toBe(0);
    expect(elevation(a, 1.5, 0.5)).toBeCloseTo(-WATER_DEPTH);
    expect(elevation(a, 1.2, 0.5)).toBeGreaterThan(-WATER_DEPTH);
    expect(elevation(a, 1.2, 0.5)).toBeLessThan(0);
    expect(elevation(a, 2.9, 0)).toBe(2 * HEIGHT_STEP);
    expect(elevation(a, 99, -5)).toBe(2 * HEIGHT_STEP);
  });
});

describe('buildTerrain (heightfield 0,5 m)', () => {
  it('peta datar: 2×2 sub-petak per tile menghadap atas, tanpa dinding', () => {
    const mesh = buildTerrain(area(['grass', 'grass', 'grass'], [0, 0, 0]));
    expect(mesh.quads).toEqual({ top: 12, rock: 0 });
    expect(mesh.positions).toHaveLength(12 * 4 * 3);
    expect(mesh.indices).toHaveLength(12 * 6);
    expect(new Set(normalsOf(mesh).map((n) => n.join()))).toEqual(new Set(['0,1,0']));
  });
  it('dataran tinggi: tepinya jadi lereng batu miring ke petak yang lebih rendah, puncak tetap utuh', () => {
    const mesh = buildTerrain(area(['grass', 'grass', 'grass'], [0, 1, 0]));
    expect(mesh.quads.rock).toBeGreaterThan(0);
    const steep = mesh.normals.filter((_, i) => i % 3 === 0);
    expect(Math.max(...steep)).toBeGreaterThan(0.5);
    expect(Math.min(...steep)).toBeLessThan(-0.5);
    expect(mesh.layers).toContain(layerIndex('cliff'));
    const a = area(['grass', 'grass', 'grass'], [0, 1, 0]);
    for (const x of [1, 1.25, 1.5, 1.75, 2]) expect(elevation(a, x, 0.5)).toBeCloseTo(HEIGHT_STEP);
    expect(elevation(a, 0.5, 0.5)).toBeCloseTo(0);
  });
  it('tebing tinggi tetap satu lereng utuh sampai puncaknya', () => {
    const mesh = buildTerrain(area(['grass', 'grass'], [0, 3]));
    const ys = mesh.positions.filter((_, i) => i % 3 === 1);
    expect(Math.max(...ys)).toBeCloseTo(3 * HEIGHT_STEP);
    expect(Math.min(...ys)).toBeCloseTo(0);
  });
  it('tepi air landai memakai tekstur tile di atasnya (pasir), bukan batu', () => {
    const mesh = buildTerrain(area(['sand', 'water'], [0, 0]));
    expect(mesh.quads.rock).toBe(0);
    expect(mesh.layers[0]).toBe(layerIndex('sand'));
    const ys = mesh.positions.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeCloseTo(-WATER_DEPTH);
  });
  it('UV memakai koordinat dunia (tekstur tidak berulang per petak) & atribut lapisan lengkap', () => {
    const mesh = buildTerrain(area(['grass', 'path'], [0, 0]));
    const vertices = mesh.positions.length / 3;
    expect(mesh.uvs.length).toBe(vertices * 2);
    expect(mesh.layers.length).toBe(vertices * 4);
    expect(mesh.weights.length).toBe(vertices * 4);
    for (let v = 0; v < vertices; v++) {
      expect(mesh.uvs[v * 2]).toBe(mesh.positions[v * 3]);
      expect(mesh.uvs[v * 2 + 1]).toBe(mesh.positions[v * 3 + 2]);
      const w = mesh.weights.slice(v * 4, v * 4 + 4);
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    }
  });
  it('lereng utara/selatan menghadap petak yang lebih rendah pada peta 2D', () => {
    const mesh = buildTerrain(area(['grass', 'grass', 'grass'], [0, 1, 0], 1, 3));
    const nz = mesh.normals.filter((_, i) => i % 3 === 2);
    expect(Math.max(...nz)).toBeGreaterThan(0.5);
    expect(Math.min(...nz)).toBeLessThan(-0.5);
  });
});

describe('tampilan tanah alami (P1-04b)', () => {
  it('tileHash deterministik di [0,1) & berbeda antar petak', () => {
    expect(tileHash(3, 4)).toBe(tileHash(3, 4));
    expect(tileHash(3, 4)).not.toBe(tileHash(4, 3));
    for (let i = 0; i < 50; i++) {
      const h = tileHash(i, i * 7, i % 3);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
    }
  });
  it('setiap vertex punya warna variasi halus per petak', () => {
    const mesh = buildTerrain(area(['grass', 'grass'], [0, 1]));
    expect(mesh.colors).toHaveLength(mesh.positions.length);
    for (const c of mesh.colors) expect(Math.abs(c - 1)).toBeLessThanOrEqual(TERRAIN_LOOK.jitter + 1e-9);
  });
  it('air: permukaan transparan per petak air dipecah sel 0,5 m, di bawah tanah & di atas dasar kolam', () => {
    const water = buildWater(area(['grass', 'water', 'water'], [0, 0, 0]));
    const n = WATER.look.subdiv;
    expect(water.indices).toHaveLength(2 * n * n * 6);
    expect(water.positions).toHaveLength(2 * (n + 1) * (n + 1) * 3);
    const xs = [...new Set(water.positions.filter((_, i) => i % 3 === 0))].sort((a, b) => a - b);
    expect(xs).toEqual([1, 1.5, 2, 2, 2.5, 3].filter((v, i, a) => a.indexOf(v) === i));
    const ys = water.positions.filter((_, i) => i % 3 === 1);
    expect(new Set(ys)).toEqual(new Set([WATER.surface]));
    expect(WATER.surface).toBeLessThan(0);
    expect(WATER.surface).toBeGreaterThan(-WATER_DEPTH);
  });
  it('air tidak melayang keluar bibir tebing: pinggirannya berhenti sebelum tanah turun (P1B-48)', () => {
    const [w, h] = [5, 4];
    const terrain = Array.from({ length: w * h }, (_, i) => (i % w === 2 ? 'water' : 'grass'));
    const levels = Array.from({ length: w * h }, (_, i) => (i < w * 2 ? 2 : 0));
    const tiles = area(terrain, levels, w, h);
    const water = buildWater({ ...tiles, field: heightfieldOf(tiles) });
    const top = 2 * HEIGHT_STEP + WATER.surface;
    const drawn = water.indices.map((v) => ({
      x: water.positions[v * 3] ?? 0,
      y: water.positions[v * 3 + 1] ?? 0,
      z: water.positions[v * 3 + 2] ?? 0,
    }));
    const upper = drawn.filter((p) => Math.abs(p.y - top) < 1e-6);
    const beside = upper.filter((p) => p.x < 2 || p.x > 3);
    expect(beside.length).toBeGreaterThan(0);
    expect(Math.max(...beside.map((p) => p.z))).toBeLessThan(2);
    expect(Math.max(...upper.filter((p) => p.x > 2 && p.x < 3).map((p) => p.z))).toBe(2);
  });
  it('air di dataran tinggi (sungai antar-ketinggian) ikut naik sesuai tingkatnya', () => {
    const water = buildWater(area(['water', 'water'], [2, 0]));
    const ys = water.positions.filter((_, i) => i % 3 === 1);
    const per = (WATER.look.subdiv + 1) ** 2;
    expect(ys.slice(0, per).every((y) => Math.abs(y - (2 * HEIGHT_STEP + WATER.surface)) < 1e-9)).toBe(true);
    expect(ys.slice(per).every((y) => y === WATER.surface)).toBe(true);
  });
});

const hill = (cx: number, cy: number, r: number, height: number, flat = 0): MapObject => ({
  id: 9,
  kind: 'hill',
  name: '',
  x: cx - r,
  y: cy - r,
  w: r * 2,
  h: r * 2,
  props: { height, flat },
});
const grassField = (n: number, objects: MapObject[]) =>
  area(new Array<string>(n * n).fill('grass'), new Array<number>(n * n).fill(0), n, n, objects);

describe('kontur bukit & lembah (objek hill)', () => {
  it('bentuk halus: puncak datar sesuai flat, nol di tepi elips', () => {
    expect(hillShape(0, 0.3)).toBe(1);
    expect(hillShape(0.3, 0.3)).toBe(1);
    expect(hillShape(1, 0.3)).toBe(0);
    expect(hillShape(0.65, 0.3)).toBeCloseTo(0.5);
  });
  it('bukit menaikkan sudut petak, lembah (tinggi negatif) menurunkan, di luar elips tetap 0', () => {
    const a = grassField(12, [hill(6, 6, 4, 2, 0.25), hill(6, 6, 2, -0.5)]);
    expect(cornerHill(a, 6, 6)).toBeCloseTo(1.5);
    expect(cornerHill(a, 6, 2)).toBeCloseTo(0);
    expect(cornerHill(a, 0, 0)).toBe(0);
    expect(elevation(a, 1, 1)).toBe(0);
  });
  it('tinggi di dalam petak mengikuti dua segitiga mesh (kontinu, tanpa loncatan di batas petak)', () => {
    const a = grassField(12, [hill(6, 6, 5, 2)]);
    for (const [x, y] of [
      [4, 5],
      [5, 4],
      [7, 7],
    ] as const) {
      expect(hillAt(a, x, y)).toBeCloseTo(cornerHill(a, x, y));
      expect(hillAt(a, x - 1e-9, y)).toBeCloseTo(hillAt(a, x, y), 6);
      expect(hillAt(a, x, y - 1e-9)).toBeCloseTo(hillAt(a, x, y), 6);
    }
    const mid = hillAt(a, 4.5, 5.5);
    expect(mid).toBeGreaterThan(Math.min(cornerHill(a, 4, 5), cornerHill(a, 5, 6)) - 1e-9);
  });
  it('mesh: petak di lereng jadi 2 segitiga ber-normal miring, petak datar tetap 4 titik', () => {
    const flat = buildTerrain(grassField(4, []));
    expect(flat.positions.length / 3).toBe(16 * 4 * 4);
    const m = buildTerrain(grassField(8, [hill(4, 4, 3, 1)]));
    expect(m.positions.length / 3).toBe(64 * 4 * 4);
    const tilted = m.normals.filter((_, i) => i % 3 === 1).some((ny) => ny < 0.99);
    expect(tilted).toBe(true);
    expect(m.quads.top + m.quads.rock).toBe(64 * 4);
  });
  it('tebing di lereng bukit ikut terangkat', () => {
    const t = new Array<string>(36).fill('grass');
    const h = new Array<number>(36).fill(0);
    for (let y = 0; y < 6; y++) for (let x = 3; x < 6; x++) h[y * 6 + x] = 1;
    const m = buildTerrain(area(t, h, 6, 6, [hill(3, 3, 3, 0.8, 0.4)]));
    const ys = m.positions.filter((_, i) => i % 3 === 1);
    expect(Math.max(...ys)).toBeGreaterThan(1.6);
    expect(m.quads.rock).toBeGreaterThan(0);
  });
});

describe('tebing batu alami (P1B-04b)', () => {
  const cliffArea = () => area(['grass', 'grass', 'grass', 'grass'], [0, 0, 2, 2], 2, 2);
  const projected = (mesh: ReturnType<typeof buildTerrain>) => {
    const signs = new Set<number>();
    let total = 0;
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => (mesh.indices[t + k] ?? 0) * 3);
      const p = (i: number | undefined, o: number) => mesh.positions[(i ?? 0) + o] ?? 0;
      const cross = (p(b, 0) - p(a, 0)) * (p(c, 2) - p(a, 2)) - (p(b, 2) - p(a, 2)) * (p(c, 0) - p(a, 0));
      signs.add(Math.sign(cross));
      total += Math.abs(cross) / 2;
    }
    return { signs, total };
  };
  it('lereng curam dipecah halus & permukaannya bergeser tak beraturan (bukan bidang rata)', () => {
    const mesh = buildTerrain(cliffArea());
    expect(mesh.quads.rock).toBeGreaterThan(0);
    const sub = TERRAIN_SHAPE.rock.subdiv;
    expect(mesh.positions.length / 3).toBe(mesh.quads.top * 4 + mesh.quads.rock * (sub + 1) ** 2);
    const lattice = (v: number) => Math.abs(v * 2 * sub - Math.round(v * 2 * sub)) < 1e-6;
    const moved = Array.from({ length: mesh.positions.length / 3 }, (_, v) => v).filter(
      (v) => !lattice(mesh.positions[v * 3] ?? 0) || !lattice(mesh.positions[v * 3 + 2] ?? 0),
    );
    expect(moved.length).toBeGreaterThan(0);
  });
  it('tingkat Rendah: lereng curam tidak dipecah (subdivisi 1), jumlah quad sama, segitiga lebih sedikit (P1B-11d)', () => {
    const full = buildTerrain(cliffArea());
    const low = buildTerrain(cliffArea(), undefined, 1);
    expect(low.quads).toEqual(full.quads);
    expect(low.positions.length / 3).toBe((low.quads.top + low.quads.rock) * 4);
    expect(low.indices.length).toBeLessThan(full.indices.length);
  });
  it('tanpa retak/celah: proyeksi semua segitiga menutup peta tepat sekali', () => {
    for (const a of [cliffArea(), area(['grass', 'grass', 'grass'], [0, 3, 0], 3, 1), area(['grass', 'water', 'sand'], [1, 0, 0])]) {
      const { signs, total } = projected(buildTerrain(a));
      expect(signs.size).toBe(1);
      expect(total).toBeCloseTo(a.width * a.height, 4);
    }
  });
  it('batu memudar halus ke rumput: tengah tebing penuh batu, bibir tebing campuran, rumput jauh tanpa batu', () => {
    const mesh = buildTerrain(cliffArea());
    const cliff = layerIndex('cliff');
    const rockWeights = Array.from({ length: mesh.positions.length / 3 }, (_, v) => {
      const slot = mesh.layers.slice(v * 4, v * 4 + 4).indexOf(cliff);
      return slot < 0 ? 0 : (mesh.weights[v * 4 + slot] ?? 0);
    });
    expect(Math.max(...rockWeights)).toBeCloseTo(1);
    expect(rockWeights.some((w) => w > 0.1 && w < 0.9)).toBe(true);
    expect(rockWeights.filter((w) => w === 0).length).toBeGreaterThan(0);
    for (let v = 0; v < mesh.weights.length / 4; v++)
      expect(mesh.weights.slice(v * 4, v * 4 + 4).reduce((s, w) => s + w, 0)).toBeCloseTo(1);
  });
  it('normal tebing tetap satuan & menghadap keluar (tidak terbalik)', () => {
    const mesh = buildTerrain(cliffArea());
    for (let v = 0; v < mesh.normals.length / 3; v++) {
      const n = mesh.normals.slice(v * 3, v * 3 + 3);
      expect(Math.hypot(...n)).toBeCloseTo(1, 4);
      expect(n[1] ?? 0).toBeGreaterThan(0);
    }
  });
  it('tepi peta & tepi lereng yang bersebelahan dengan petak landai tidak ikut bergeser', () => {
    const hf = heightfieldOf(cliffArea());
    expect(rockPoint(hf, 1, 0.5)).not.toEqual([1, heightAt(hf, 1, 0.5), 0.5]);
    const mesh = buildTerrain(cliffArea());
    for (let v = 0; v < mesh.positions.length / 3; v++) {
      const x = mesh.positions[v * 3] ?? 0;
      const z = mesh.positions[v * 3 + 2] ?? 0;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(z).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(2);
      expect(z).toBeLessThanOrEqual(2);
    }
  });
  it('withLayer menyisipkan batu ke slot paling kosong & menormalkan bobot', () => {
    const cliff = layerIndex('cliff');
    const grass = layerIndex('grass');
    const out = withLayer(
      [grass, grass, grass, grass],
      [
        [1, 0, 0, 0],
        [1, 0, 0, 0],
      ],
      [0, 0.5],
      cliff,
    );
    expect(out.layers).toContain(cliff);
    expect(out.layers[0]).toBe(grass);
    expect(out.weights[0]).toEqual([1, 0, 0, 0]);
    expect(out.weights[1]?.[out.layers.indexOf(cliff)]).toBeCloseTo(0.5);
    expect(withLayer([grass, grass, grass, grass], [[1, 0, 0, 0]], [0], cliff).layers).toEqual([grass, grass, grass, grass]);
  });
});

describe('tepi air menyatu (P1B-04b)', () => {
  it('pasir dekat permukaan air tampak basah, dasar makin dalam makin gelap, darat jauh tetap', () => {
    const { wet, deep, band } = TERRAIN_SHAPE.shore;
    expect(shoreShade(1, null)).toBe(1);
    expect(shoreShade(WATER.surface + band + 0.01, WATER.surface)).toBe(1);
    expect(shoreShade(WATER.surface, WATER.surface)).toBeCloseTo(1 - wet);
    expect(shoreShade(-WATER_DEPTH, WATER.surface)).toBeCloseTo(1 - deep);
    expect(shoreShade(WATER.surface + band / 2, WATER.surface)).toBeGreaterThan(1 - wet);
  });
  it('vertex di tepi & dasar kolam lebih gelap dari rumput jauh dari air', () => {
    const mesh = buildTerrain(area(['grass', 'grass', 'grass', 'sand', 'water'], [0, 0, 0, 0, 0]));
    const tone = (x: number) => {
      const vs = Array.from({ length: mesh.positions.length / 3 }, (_, v) => v).filter(
        (v) => Math.abs((mesh.positions[v * 3] ?? 0) - x) < 1e-6,
      );
      return Math.min(...vs.map((v) => mesh.colors[v * 3] ?? 0));
    };
    expect(tone(0.5)).toBeGreaterThan(1 - TERRAIN_LOOK.jitter - 1e-6);
    expect(tone(4.5)).toBeLessThan(1 - TERRAIN_SHAPE.shore.deep + TERRAIN_LOOK.jitter + 1e-6);
    expect(shoreSurface(area(['grass', 'water'], [0, 0]), 1, 0.5)).toBeCloseTo(WATER.surface);
    expect(shoreSurface(area(['grass', 'grass', 'grass', 'water'], [0, 0, 0, 0]), 0.5, 0.5)).toBeNull();
  });
});

describe('lantai interior bertepi tegas (P1B-10a)', () => {
  const hf = { cols: 2, rows: 1, cell: 0.5, data: new Float32Array(6) };
  const wood = layerIndex('wood_floor');
  const tile = layerIndex('ceramic');
  const splat = new Uint8Array([wood, wood, 0, wood, tile, 128, tile, tile, 0, wood, wood, 0, wood, tile, 128, tile, tile, 0]);
  it('luar ruangan tetap membaur di titik sudut bersama', () => {
    const soft = splatBlend(splat, hf, 0, 0);
    expect(soft.weights.some((w) => w[0] > 0 && w[0] < 1)).toBe(true);
  });
  it('interior memakai satu lantai dominan per sel sehingga sambungan jatuh tepat di garis sel', () => {
    const left = splatBlend(splat, hf, 0, 0, true);
    const right = splatBlend(splat, hf, 1, 0, true);
    expect(left.layers[0]).toBe(wood);
    expect(right.layers[0]).toBe(tile);
    for (const w of [...left.weights, ...right.weights]) expect(w).toEqual([1, 0, 0, 0]);
  });
});

describe('splatBlend titik sudut murni (P1B-10a)', () => {
  it('titik bersplat [a, a, 0] tetap berbobot penuh untuk layer itu', () => {
    const hf = { cols: 1, rows: 1, cell: 0.5, data: new Float32Array(4) };
    const grass = layerIndex('grass');
    const dirt = layerIndex('dirt');
    const blend = splatBlend(new Uint8Array([dirt, dirt, 0, grass, grass, 0, grass, grass, 0, grass, grass, 0]), hf, 0, 0);
    const slot = blend.layers.indexOf(dirt);
    expect(blend.weights[0]?.[slot]).toBe(1);
  });
});
