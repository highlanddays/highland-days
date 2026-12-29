import { describe, expect, it } from 'vitest';
import { FAR_VIEW, HEIGHT_STEP, WATER } from '../../config/world';
import { layerIndex } from '../map/blend';
import {
  bakeFar,
  coarsen,
  decodeFar,
  farTerrain,
  farWater,
  mergeFar,
  packDeltas,
  packRuns,
  pickInto,
  unpackDeltas,
  unpackRuns,
} from './logic';

const W = 8;
const H = 8;
const cell = 0.5;
const cols = W / cell;
const rows = H / cell;
const lift = (x: number, z: number) => 0.3 * x + 0.1 * z;

function source(water: (tx: number, ty: number) => boolean = () => false) {
  const data = new Float32Array((cols + 1) * (rows + 1));
  const splat = new Uint8Array(data.length * 3);
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const k = j * (cols + 1) + i;
      data[k] = lift(i * cell, j * cell);
      splat[k * 3] = i * cell < W / 2 ? layerIndex('grass') : layerIndex('sand');
    }
  const terrain = Array.from({ length: W * H }, (_, t) => (water(t % W, Math.floor(t / W)) ? 'water' : 'grass'));
  const heights = Array.from({ length: W * H }, () => 0);
  return { width: W, height: H, terrain, heights, field: { cols, rows, cell, data }, splat };
}

describe('medan jauh sepulau (P1B-31b1)', () => {
  it('dipanggang tiap 2 m dari titik medan asli, lalu terbaca ulang sampai 1 cm', () => {
    const far = decodeFar(bakeFar(source()));
    expect(far.field.cell).toBe(FAR_VIEW.cell);
    expect(far.field.cols).toBe(W / FAR_VIEW.cell);
    for (let j = 0; j <= far.field.rows; j++)
      for (let i = 0; i <= far.field.cols; i++) expect(far.field.data[j * (far.field.cols + 1) + i]).toBeCloseTo(lift(i * 2, j * 2), 2);
    expect(far.splat[0]).toBe(layerIndex('grass'));
    expect(far.splat[far.field.cols * 3]).toBe(layerIndex('sand'));
  });

  it('kotak 2 m berisi petak air ditandai muka airnya; selebihnya kosong', () => {
    const far = decodeFar(bakeFar(source((tx, ty) => tx === 5 && ty === 2)));
    expect(far.water[1 * far.field.cols + 2]).toBe(0);
    expect([...far.water].filter((v) => v !== FAR_VIEW.noWater)).toHaveLength(1);
    const sea = farWater(far, { x0: 0, z0: 0, x1: W, z1: H });
    expect(sea.indices).toHaveLength(6);
    expect(sea.positions.filter((_, i) => i % 3 === 1).every((y) => y === 0 * HEIGHT_STEP + WATER.surface)).toBe(true);
    expect(sea.seas.every((s) => s === 1)).toBe(true);
  });

  it('potong medan per wilayah: tiap kotak 2 segitiga + rok tepi turun ke bawah tanpa celah', () => {
    const far = decodeFar(bakeFar(source()));
    const mesh = farTerrain(far, { x0: 0, z0: 0, x1: 4, z1: 4 });
    const quads = 2 * 2;
    const edges = 2 * 4;
    expect(mesh.indices.length).toBe(quads * 6 + edges * 12);
    const ys = mesh.positions.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeLessThan(lift(0, 0) - FAR_VIEW.skirt + 0.01);
    expect(mesh.positions[1]).toBeCloseTo(lift(0, 0) - FAR_VIEW.sink, 4);
    expect(mesh.layers.length / 4).toBe(mesh.positions.length / 3);
    for (let v = 0; v < mesh.weights.length; v += 4) {
      const sum = (mesh.weights[v] ?? 0) + (mesh.weights[v + 1] ?? 0) + (mesh.weights[v + 2] ?? 0) + (mesh.weights[v + 3] ?? 0);
      expect(sum).toBeCloseTo(1, 4);
    }
  });

  it('gabungan banyak potong: indeks tiap potong bisa dipilih tanpa tumpang tindih', () => {
    const far = decodeFar(bakeFar(source()));
    const parts = ['0:0', '1:0'].map((key, i) => ({
      key,
      terrain: farTerrain(far, { x0: i * 4, z0: 0, x1: (i + 1) * 4, z1: 4 }),
      water: farWater(far, { x0: i * 4, z0: 0, x1: (i + 1) * 4, z1: 4 }),
    }));
    const m = mergeFar(parts);
    const a = m.spans.get('0:0')?.terrain;
    const b = m.spans.get('1:0')?.terrain;
    if (!a || !b) throw new Error('span hilang');
    expect(a.end).toBe(b.start);
    const out = new Uint32Array(m.terrain.indices.length).fill(7);
    const count = pickInto(m.terrain.indices, [b], out);
    expect(count).toBe(b.end - b.start);
    const second = out.subarray(0, count);
    expect(Math.min(...second)).toBe(m.terrain.positions.length / 3 - (parts[1]?.terrain.positions.length ?? 0) / 3);
  });

  it('tingkat Hemat: medan jauh 4 m, muka air kotak besar diambil dari kotak kecil', () => {
    const far = decodeFar(bakeFar(source((tx, ty) => tx === 1 && ty === 1)));
    const half = coarsen(far, 2);
    expect(half.field.cell).toBe(4);
    expect(half.field.cols).toBe(2);
    expect(half.field.data[1]).toBeCloseTo(lift(4, 0), 2);
    expect(half.water[0]).toBe(0);
    expect(coarsen(far, 1)).toBe(far);
  });
});

describe('pemadatan data medan jauh (anggaran unduhan)', () => {
  it('selisih tinggi varint bolak-balik tanpa rugi, termasuk tebing curam & nilai negatif', () => {
    const values = Int32Array.from([0, 1, -1, 5, 300, -4000, -4001, 70000, 0]);
    const packed = packDeltas(values);
    expect([...unpackDeltas(packed, values.length)]).toEqual([...values]);
    expect(packDeltas(Int32Array.from([1, 2, 3, 2])).length).toBe(4);
  });

  it('air run-length bolak-balik tanpa rugi, deret panjang dipecah per 255', () => {
    const water = new Int16Array(600).fill(FAR_VIEW.noWater);
    water[10] = 0;
    water[11] = 2;
    water[12] = 220;
    water[13] = -300;
    const packed = packRuns(water);
    expect([...unpackRuns(packed, water.length)]).toEqual([...water]);
    expect(packed.length).toBeLessThan(30);
  });
});
