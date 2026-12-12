import { describe, expect, it } from 'vitest';
import { GROUND } from '../src/config/ground';
import { PAVING } from '../src/config/world';
import { hexCell, hexGrid, hexPaver } from '../scripts/textures/pavers';

const areas = (meters: number, n: number) => {
  const counts = new Map<number, number>();
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const c = hexPaver((x + 0.5) / n, (y + 0.5) / n, meters);
      counts.set(c.id, (counts.get(c.id) ?? 0) + 1);
    }
  return counts;
};

describe('pola paving segi enam (hexagon)', () => {
  it('blok kecil ±20 cm & hampir beraturan di tekstur tanah 3 m maupun tekstur prop 1 m', () => {
    expect(PAVING.across).toBeLessThanOrEqual(0.22);
    for (const meters of [GROUND.worldScale, PAVING.surfaceMeters]) {
      const { rows, stretch } = hexGrid(meters);
      expect(rows * PAVING.across).toBeCloseTo(meters, 6);
      expect(Math.abs(stretch - 1)).toBeLessThan(PAVING.maxStretch);
    }
  });

  it('setiap blok punya luas sama (sarang lebah tanpa celah)', () => {
    const { rows, pairs } = hexGrid(1);
    const counts = areas(1, 420);
    expect(counts.size).toBe(rows * pairs * 2);
    const list = [...counts.values()];
    const mean = list.reduce((a, b) => a + b, 0) / list.length;
    for (const a of list) expect(Math.abs(a - mean) / mean).toBeLessThan(0.03);
  });

  it('pola berulang tanpa sambungan di tepi tekstur', () => {
    for (const meters of [GROUND.worldScale, PAVING.surfaceMeters])
      for (const t of [0.013, 0.31, 0.5, 0.77, 0.99]) {
        expect(hexPaver(0.0001, t, meters).id).toBe(hexPaver(1.0001, t, meters).id);
        expect(hexPaver(t, 0.0001, meters).id).toBe(hexPaver(t, 1.0001, meters).id);
        expect(hexPaver(1e-7, t, meters).edge).toBeCloseTo(hexPaver(1 - 1e-7, t, meters).edge, 4);
      }
  });

  it('segi enam bersisi datar atas-bawah: tengah blok jauh dari nat, sudut kiri-kanan runcing', () => {
    const center = hexCell(0, 0.1, 5, 3);
    expect(center.edge).toBeCloseTo(0.5, 2);
    expect(hexCell(0, 0, 5, 3).edge).toBeCloseTo(0, 2);
    const corner = hexCell(0.95 / Math.sqrt(3) / (3 * Math.sqrt(3)), 0.1, 5, 3);
    expect(corner.edge).toBeLessThan(0.06);
  });
});
