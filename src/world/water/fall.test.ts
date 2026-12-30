import { describe, expect, it } from 'vitest';
import { WATERFALL } from '../../config/world';
import { fallGeometry } from './fall';

const shape = { width: 3, top: 4, bottom: 1, reach: 1.2 };
const read = () => {
  const g = fallGeometry(shape);
  const [position, flow] = [g.getAttribute('position'), g.getAttribute('aFlow')];
  return Array.from({ length: position.count }, (_, i) => ({
    x: position.getX(i),
    y: position.getY(i),
    z: position.getZ(i),
    pool: flow.getW(i) === 1,
  }));
};

describe('bentuk air terjun (P1B-48)', () => {
  it('tirai melengkung dari bibir ke permukaan air, makin ke bawah makin jauh dari tebing', () => {
    const sheet = read().filter((p) => !p.pool);
    expect(Math.max(...sheet.map((p) => p.y))).toBeCloseTo(shape.top + 0.015);
    expect(Math.min(...sheet.map((p) => p.y))).toBeLessThanOrEqual(shape.bottom);
    const middle = sheet.filter((p) => Math.abs(p.x) < WATERFALL.cell / 2).sort((a, b) => b.y - a.y || a.z - b.z);
    middle.slice(1).forEach((p, i) => {
      expect(p.z).toBeGreaterThanOrEqual((middle[i]?.z ?? 0) - 1e-6);
    });
  });

  it('buih mengambang di permukaan air, di kaki tirai, bukan bulatan yang menonjol', () => {
    const pool = read().filter((p) => p.pool);
    expect(pool.length).toBeGreaterThan(0);
    for (const p of pool) expect(p.y).toBeCloseTo(shape.bottom + 0.03);
    expect(Math.min(...pool.map((p) => p.z))).toBeLessThan(shape.reach);
    expect(Math.max(...pool.map((p) => p.z))).toBeGreaterThan(shape.reach);
  });
});
