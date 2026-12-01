import { GRAPHICS } from '../../config/graphics';
import { describe, expect, it } from 'vitest';
import { WATER } from '../../config/world';
import { buildWater } from '../map/terrain';
import { cornerFlow, flowAt, flowField, isFlowing } from './flow';

const grid = (rows: string[]) => {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const cells = rows.join('').split('');
  return {
    width,
    height,
    terrain: cells.map((c) => (c === '.' ? 'grass' : 'water')),
    heights: cells.map((c) => (c === '.' ? 0 : Number(c))),
  };
};

describe('medan arus air (sungai mengalir, kolam diam)', () => {
  it('kolam tertutup & datar: diam total', () => {
    const area = grid(['.....', '.000.', '.000.', '.....']);
    const field = flowField(area);
    expect(Array.from(field.x).every((v) => v === 0)).toBe(true);
    expect(Array.from(field.z).every((v) => v === 0)).toBe(true);
  });

  it('sungai lurus utara→selatan mengalir searah ke hilir dengan kecepatan dari balance', () => {
    const area = grid(['..00..', '..00..', '..00..', '..00..', '..00..', '..00..']);
    const field = flowField(area);
    for (let y = 0; y < 6; y++)
      for (const x of [2, 3]) {
        const f = flowAt(field, x + 0.5, y + 0.5);
        expect(f.z).toBeGreaterThan(0);
        expect(Math.abs(f.x)).toBeLessThan(0.05);
        expect(Math.hypot(f.x, f.z)).toBeCloseTo(WATER.flow.speed, 5);
      }
  });

  it('dari hulu tinggi lewat curug ke muara terendah di tepi peta; makin curam makin deras', () => {
    const area = grid(['..2...', '..2...', '..1...', '..0...', '0000..', '......']);
    const field = flowField(area);
    expect(flowAt(field, 2.5, 0.5).z).toBeGreaterThan(0);
    expect(flowAt(field, 2.5, 2.5).z).toBeGreaterThan(0);
    const mouth = flowAt(field, 0.5, 4.5);
    expect(mouth.x).toBeLessThan(0);
    const speed = (x: number, z: number) => Math.hypot(flowAt(field, x, z).x, flowAt(field, x, z).z);
    expect(speed(2.5, 0.5)).toBeGreaterThan(speed(0.5, 4.5));
  });

  it('dua badan air terpisah: sungai mengalir, kolam di sebelahnya tetap diam', () => {
    const area = grid(['0.....', '0..00.', '0..00.', '0.....']);
    const field = flowField(area);
    expect(isFlowing(field, 6)).toBe(true);
    expect(isFlowing(field, 9)).toBe(false);
    expect(cornerFlow(field, 3, 1, 3, 1)).toEqual({ x: 0, z: 0 });
  });

  it('deterministik', () => {
    const area = grid(['..00..', '.0000.', '..00..', '..00..']);
    expect(flowField(area)).toEqual(flowField(area));
  });

  it('mesh air menyimpan arus per sudut (2 angka per titik); kolam bernilai nol', () => {
    const river = buildWater(grid(['.00.', '.00.', '.00.']));
    expect(river.flows).toHaveLength((river.positions.length / 3) * 2);
    expect(river.flows.filter((_, i) => i % 2 === 1).every((z) => z > 0)).toBe(true);
    const pond = buildWater(grid(['....', '.00.', '....']));
    expect(pond.flows.every((v) => v === 0)).toBe(true);
  });

  it('muara sungai di luar peta (rok tepi) ikut arus petak tepinya', () => {
    const area = grid(['.00.', '.00.', '.00.']);
    const water = buildWater(area, 4);
    const skirt = water.flows.slice(0, 8 * 2);
    expect(skirt.some((v) => v !== 0)).toBe(true);
  });

  it('air muara di luar peta dipecah per langkah lengkung dunia (tidak tenggelam di bawah dasar alur)', () => {
    const water = buildWater(grid(['.00.', '.00.', '.00.']), 40);
    const xs = new Set<number>();
    const zs: number[] = [];
    for (let v = 0; v < water.positions.length / 3; v++)
      if ((water.positions[v * 3 + 2] ?? 0) < 0) {
        xs.add(water.positions[v * 3] ?? 0);
        zs.push(water.positions[v * 3 + 2] ?? 0);
      }
    const steps = [...new Set(zs)].sort((a, b) => a - b);
    expect(steps[0]).toBe(-40);
    for (let i = 1; i < steps.length; i++) expect((steps[i] ?? 0) - (steps[i - 1] ?? 0)).toBeLessThanOrEqual(GRAPHICS.curve.step);
    expect([...xs].sort()).toEqual([1, 3]);
  });

  it('area vektor memakai arus hasil panggang (mengikuti kelokan sungai), bukan tebakan dari bentuk petak', () => {
    const area = grid(['.00.', '.00.', '.00.']);
    const flow = new Float32Array(4 * 3 * 2);
    for (const i of [1, 2, 5, 6, 9, 10]) flow[i * 2] = 0.7;
    const field = flowField({ ...area, flow });
    expect(flowAt(field, 1.5, 1.5).x).toBeCloseTo(0.7, 5);
    expect(flowAt(field, 1.5, 1.5).z).toBe(0);
    expect(flowAt(field, 0.5, 0.5)).toEqual({ x: 0, z: 0 });
    expect(field.body[1]).toBe(field.body[10]);
  });
});
