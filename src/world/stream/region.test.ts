import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readChunk } from '../../../tests/world-files';
import { TERRAIN_SHAPE } from '../../config/world';
import { buildBeds } from '../map/bed';
import { beyondSea, isBlocked, type AreaData } from '../map/logic';
import { buildTerrain, buildWater, type TileRegion } from '../map/terrain';
import { scatterFlowers, scatterLilies, scatterReeds, scatterRocks } from '../nature/decor';
import { bakeVector } from '../vector/bake';
import { applyChunk, openStream, readBaked } from '../vector/load';
import { CellPages, cellOf, type Cells } from '../map/pages';
import { chunkBytes } from '../vector/pack';
import { splitBaked } from '../vector/stream';
import { terrainList } from '../map/tiles';
import { DETAIL_ZONES } from '../../../tests/places';

const source = {
  id: 'uji_region',
  width: 128,
  height: 96,
  settings: { stream: true },
  shapes: [
    {
      kind: 'coast',
      points: [
        [6, 6],
        [122, 8],
        [120, 90],
        [8, 88],
      ],
    },
    { kind: 'flowers', density: 0.4 },
    {
      kind: 'pond',
      spring: true,
      points: [
        [18, 18],
        [22, 18],
        [22, 22],
        [18, 22],
      ],
    },
    {
      kind: 'river',
      points: [
        [20, 20],
        [70, 50],
        [100, 95],
      ],
    },
    {
      kind: 'pond',
      points: [
        [30, 60],
        [44, 58],
        [46, 72],
        [32, 74],
      ],
    },
    { kind: 'field', x: 66, y: 20, w: 8, h: 6 },
  ],
  objects: [{ kind: 'spawn', x: 60, y: 40, props: { id: 'start' } }],
};

const baked = () => {
  const { baked: b, issues } = bakeVector(source);
  expect(issues).toEqual([]);
  if (!b) throw new Error('gagal panggang');
  return b;
};

const full = (): AreaData => {
  const area = readBaked(baked()).area;
  if (!area) throw new Error('area kosong');
  return area;
};

const quarters: TileRegion[] = [
  { x0: 0, y0: 0, x1: 64, y1: 64 },
  { x0: 64, y0: 0, x1: 128, y1: 64 },
  { x0: 0, y0: 64, x1: 64, y1: 128 },
  { x0: 64, y0: 64, x1: 128, y1: 128 },
];
const meters = (r: TileRegion) => ({ x0: r.x0, z0: r.y0, x1: r.x1, z1: r.y1 });

describe('bangun per chunk = bagian dari bangun seluruh area (P1B-09b)', { timeout: 60_000 }, () => {
  const area = full();

  it('medan, bedengan & air per chunk menjumlah tepat sama dengan seluruh area', () => {
    const sum = (f: (r?: TileRegion) => { indices: number[] }) => quarters.reduce((s, r) => s + f(r).indices.length, 0);
    expect(sum((r) => buildTerrain(area, r))).toBe(buildTerrain(area).indices.length);
    expect(sum((r) => buildBeds(area, undefined, r))).toBe(buildBeds(area).indices.length);
    expect(sum((r) => buildWater(area, 0, undefined, r))).toBe(buildWater(area, 0).indices.length);
  });

  it('hiasan tersebar per chunk sama persis dengan sebaran seluruh area (tanpa dobel di batas)', () => {
    const blocked = (x: number, z: number) => isBlocked(area, x, z);
    const key = (p: { x: number; z: number }) => `${p.x.toFixed(3)}:${p.z.toFixed(3)}`;
    const parts = <T extends { x: number; z: number }>(f: (r?: ReturnType<typeof meters>) => T[]) =>
      quarters
        .flatMap((r) => f(meters(r)))
        .map(key)
        .sort();
    const whole = <T extends { x: number; z: number }>(f: () => T[]) => f().map(key).sort();
    expect(parts((r) => scatterFlowers(area, blocked, undefined, r))).toEqual(whole(() => scatterFlowers(area, blocked)));
    expect(parts((r) => scatterRocks(area, blocked, undefined, r))).toEqual(whole(() => scatterRocks(area, blocked)));
    expect(parts((r) => scatterReeds(area, blocked, undefined, r))).toEqual(whole(() => scatterReeds(area, blocked)));
    expect(parts((r) => scatterLilies(area, blocked, undefined, undefined, r))).toEqual(whole(() => scatterLilies(area, blocked)));
    expect(scatterFlowers(area, blocked).length).toBeGreaterThan(0);
  });
});

describe('data chunk ditulis langsung ke area yang sedang dimainkan (P1B-09b)', { timeout: 60_000 }, () => {
  it('setelah semua chunk masuk, isinya sama dengan memuat sekaligus', () => {
    const { index, chunks } = splitBaked(baked());
    const { stream } = openStream(index);
    if (!stream) throw new Error('indeks tidak terbaca');
    expect(terrainList(stream.area.terrain).every((t) => t === 'grass')).toBe(true);
    for (const c of chunks) expect(applyChunk(stream, chunkBytes(c))).toBe(`${String(c.cx)}:${String(c.cz)}`);
    const all = full();
    expect(stream.area.terrain).toEqual(all.terrain);
    expect(stream.area.heights).toEqual(all.heights);
    expect(stream.area.farmable).toEqual(all.farmable);
    expect(stream.area.flow).toEqual(all.flow);
    const field = all.field;
    if (!field || !all.splat || !all.ledges || !stream.area.field || !stream.area.splat || !stream.area.ledges)
      throw new Error('data sel kurang');
    expect(stream.area.field.data).toBeInstanceOf(CellPages);
    const read = (cells: Cells<Float32Array> | Cells<Uint8Array>, w: number, h: number, depth: number) => {
      const out: number[] = [];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let k = 0; k < depth; k++) out.push(cellOf(cells, w, depth, i, j, k));
      return out;
    };
    const v = [field.cols + 1, field.rows + 1] as const;
    expect(read(stream.area.field.data, ...v, 1)).toEqual(read(field.data, ...v, 1));
    expect(read(stream.area.splat, ...v, 3)).toEqual(read(all.splat, ...v, 3));
    expect(read(stream.area.ledges, field.cols, field.rows, 1)).toEqual(read(all.ledges, field.cols, field.rows, 1));
    expect([...stream.loaded].sort()).toEqual(['0:0', '0:1', '1:0', '1:1']);
  });
});

describe('anggaran segitiga medan per chunk di pulau (P1B-09b)', { timeout: 300_000 }, () => {
  it('chunk 64 m Bandung di kawasan rinci & sampel daratan makro di bawah anggaran medan (ADR-093)', () => {
    const dir = join(import.meta.dirname, '..', '..', '..', 'public', 'assets', 'world');
    const read = (f: string): unknown => JSON.parse(readFileSync(join(dir, f), 'utf8'));
    const { stream } = openStream(read('bandung.json'));
    if (!stream) throw new Error('indeks pulau tidak terbaca');
    for (const c of stream.index.chunks) applyChunk(stream, readChunk('bandung', c.cx, c.cz));
    const size = stream.index.chunk;
    const open = (cx: number, cz: number) => {
      for (let y = cz * size; y < Math.min(stream.area.height, (cz + 1) * size); y++)
        for (let x = cx * size; x < Math.min(stream.area.width, (cx + 1) * size); x++)
          if (!beyondSea(stream.area, x + 0.5, y + 0.5)) return false;
      return true;
    };
    const zones = DETAIL_ZONES.bandung ?? [];
    const detail = (cx: number, cz: number) =>
      zones.some((b) => (cx + 1) * size > b.x0 && cx * size < b.x1 && (cz + 1) * size > b.y0 && cz * size < b.y1);
    const land = stream.index.chunks.filter(({ cx, cz }) => (detail(cx, cz) || (cx % 4 === 1 && cz % 4 === 1)) && !open(cx, cz));
    expect(land.length).toBeGreaterThanOrEqual(80);
    const worst = Math.max(
      ...land.map(
        ({ cx, cz }) =>
          buildTerrain(stream.area, { x0: cx * size, y0: cz * size, x1: (cx + 1) * size, y1: (cz + 1) * size }).indices.length / 3,
      ),
    );
    expect(worst).toBeLessThanOrEqual(TERRAIN_SHAPE.budget.triangles);
  }, 300_000);
});
