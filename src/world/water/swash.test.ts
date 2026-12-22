import { describe, expect, it } from 'vitest';
import { SWASH, WATER } from '../../config/world';
import type { Heightfield } from '../map/height';
import { fieldDistance, shoreField, swashAt, swashClock, waveOf } from './swash';

const beach = (cols: number, rows: number, shoreX: number): Heightfield => {
  const cell = 0.5;
  const data = new Float32Array((cols + 1) * (rows + 1));
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) data[j * (cols + 1) + i] = WATER.surface + (i * cell - shoreX) * 0.1;
  return { cols, rows, cell, data };
};

const series = (x: number, z: number, d: number, from: number, to: number, step = 0.05) => {
  const out: { t: number; level: number; wet: number; film: number; foam: number; rising: boolean }[] = [];
  for (let t = from; t <= to; t += step) out.push({ t, ...swashAt(t, x, z, d) });
  return out;
};

describe('sapuan ombak (P1B-23a)', () => {
  it('jam ombak berputar tetap dan tidak negatif', () => {
    expect(swashClock(0)).toBe(0);
    expect(swashClock(SWASH.wrap * 1000 + 2500)).toBeCloseTo(2.5);
    expect(swashClock(-1000)).toBeCloseTo(SWASH.wrap - 1);
  });

  it('tinggi sapuan berada di rentang jangkauan dan naik-turun', () => {
    const s = series(12, 30, 0, 0, 120);
    const levels = s.map((p) => p.level);
    const top = Math.max(...levels);
    expect(top).toBeGreaterThan(SWASH.reach[0] * 0.6);
    expect(top).toBeLessThanOrEqual(SWASH.reach[1] * SWASH.big.boost + SWASH.wobble);
    expect(Math.min(...levels)).toBeLessThan(top * 0.2);
    expect(levels.every((l) => l >= 0)).toBe(true);
  });

  it('ombak naik cepat lalu surut lebih lambat', () => {
    const w = waveOf(10, 0.5);
    expect(w.peak - w.start).toBeLessThan(w.start + w.length - w.peak);
    const s = series(40, 8, 0, 0, 200);
    const rising = s.filter((p) => p.rising && p.level > 0).length;
    const falling = s.filter((p) => !p.rising && p.level > 0).length;
    expect(rising).toBeGreaterThan(0);
    expect(falling).toBeGreaterThan(rising * 1.5);
  });

  it('lapisan air menutup pasir di bawah garis sapuan dan buih di ujungnya', () => {
    const at = series(5, 5, 0, 0, 60).reduce((a, b) => (b.level > a.level ? b : a));
    const inside = swashAt(at.t, 5, 5, at.level * 0.4);
    const beyond = swashAt(at.t, 5, 5, at.level + 0.6);
    const front = swashAt(at.t, 5, 5, at.level);
    expect(inside.film).toBeGreaterThan(0.95);
    expect(beyond.film).toBe(0);
    expect(front.foam).toBeGreaterThan(inside.foam);
    expect(front.foam).toBeGreaterThan(beyond.foam);
  });

  it('pasir tetap basah setelah air surut lalu mengering perlahan', () => {
    const s = series(20, 20, 0.6, 0, 300);
    const dryFilm = s.filter((p) => p.film === 0 && p.wet > 0.2);
    expect(dryFilm.length).toBeGreaterThan(0);
    const far = series(20, 20, SWASH.reach[1] * SWASH.big.boost + SWASH.wobble + 0.5, 0, 300);
    expect(far.every((p) => p.wet === 0 && p.film === 0)).toBe(true);
  });

  it('tiap titik pantai berbeda waktu sehingga garis air tidak lurus', () => {
    const spread = Array.from({ length: 60 }, (_, t) => {
      const levels = Array.from({ length: 12 }, (_, i) => swashAt(t + 0.5, i * 6, 50, 0).level);
      return Math.max(...levels) - Math.min(...levels);
    });
    expect(spread.filter((d) => d > 0.3).length).toBeGreaterThan(20);
    expect(swashAt(33.3, 6, 50, 0.4)).toEqual(swashAt(33.3, 6, 50, 0.4));
  });

  it('medan jarak pantai: nol di laut, naik di darat, dipotong di sekitar laut', () => {
    const hf = beach(80, 10, 5);
    const field = shoreField(hf, (x) => x < 7);
    expect(field).not.toBeNull();
    if (!field) return;
    expect(field.x0).toBe(0);
    expect(field.cols).toBeLessThan(81);
    expect(fieldDistance(field, 2, 2)).toBe(0);
    expect(fieldDistance(field, 8, 2)).toBeCloseTo(3, 0);
    expect(fieldDistance(field, 5.5, 2)).toBeCloseTo(0.5, 0);
    expect(fieldDistance(field, 30, 2)).toBeCloseTo(SWASH.field.max, 1);
  });

  it('danau atau sungai bukan laut tidak menghasilkan medan', () => {
    expect(shoreField(beach(20, 10, 5), () => false)).toBeNull();
  });
});
