import { describe, expect, it } from 'vitest';
import { FAR_VIEW } from '../../config/world';
import { bakeFar, decodeFar } from '../far/logic';
import { tileIndex } from '../map/logic';
import { bakeVector } from './bake';
import { applyChunk, openStream, readBaked } from './load';
import { chunkBytes, decodeChunk, encodeChunk } from './pack';
import { splitBaked } from './stream';

const square = (x: number, z: number, s: number): [number, number][] => [
  [x, z],
  [x + s, z],
  [x + s, z + s],
  [x, z + s],
];

const source = {
  id: 'uji_tinggi',
  width: 130,
  height: 70,
  settings: { relief: 0, stream: true },
  shapes: [
    { kind: 'plateau', points: square(10, 10, 44), height: 210, edge: 'cliff' },
    { kind: 'plateau', points: square(76, 10, 44), height: -150, edge: 'cliff' },
    { kind: 'pond', points: square(24, 24, 14) },
  ],
  objects: [{ kind: 'spawn', x: 64, y: 60, props: { id: 'start' } }],
};

describe('tingkat petak 16-bit (P1B-37b2b1)', { timeout: 30_000 }, () => {
  it('tingkat di atas 127 m & di bawah −128 m utuh lewat panggang → chunk biner → muat', () => {
    const { baked, issues } = bakeVector(source);
    expect(issues).toEqual([]);
    if (!baked) throw new Error('gagal panggang');
    const { index, chunks } = splitBaked(baked);
    const { stream } = openStream(index);
    if (!stream) throw new Error('indeks tidak terbuka');
    for (const c of chunks) applyChunk(stream, decodeChunk(encodeChunk(chunkBytes(c))));
    const level = (x: number, z: number) => stream.area.heights[tileIndex(stream.area, x, z)];
    expect(level(15, 15)).toBe(210);
    expect(level(30, 30)).toBe(210);
    expect(level(100, 40)).toBe(-150);
    expect(level(64, 60)).toBe(0);
  });

  it('permukaan air jauh di teras tinggi tetap di tingkatnya pada medan jauh', () => {
    const { baked } = bakeVector(source);
    if (!baked) throw new Error('gagal panggang');
    const { area } = readBaked(baked);
    if (!area?.field || !area.splat) throw new Error('medan tidak termuat');
    const far = decodeFar(bakeFar({ ...area, field: area.field, splat: area.splat }, FAR_VIEW.cell));
    const levels = [...far.water].filter((w) => w !== FAR_VIEW.noWater);
    expect(levels.length).toBeGreaterThan(0);
    expect(new Set(levels)).toEqual(new Set([210]));
  });
});
