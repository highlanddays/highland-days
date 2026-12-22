import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { bevelBeam } from './bridge';

const sizeOf = (w: number, h: number, d: number, bevel: number) => {
  const g = bevelBeam(w, h, d, bevel);
  g.computeBoundingBox();
  return { g, size: g.boundingBox?.getSize(new Vector3()) };
};

describe('bevelBeam', () => {
  it('tiang tegak tumpul di keempat tepi: 28 segitiga', () => {
    expect(bevelBeam(0.12, 0.9, 0.12, 0.02).getAttribute('position').count / 3).toBe(28);
  });

  it('balok mendatar hanya tumpul di dua tepi atas: 20 segitiga, sisi bawah tetap siku', () => {
    for (const g of [bevelBeam(2, 0.1, 0.08, 0.02), bevelBeam(0.29, 0.16, 2.2, 0.02)]) {
      expect(g.getAttribute('position').count / 3).toBe(20);
      g.computeBoundingBox();
      const low = g.boundingBox?.min.y ?? 0;
      const position = g.getAttribute('position');
      const bottom = Array.from({ length: position.count }, (_, i) => position.getY(i)).filter((y) => Math.abs(y - low) < 1e-6);
      expect(bottom.length).toBeGreaterThan(0);
    }
  });

  it('ukurannya tetap sesuai lebar, tinggi, dan tebal untuk tiap arah panjang', () => {
    for (const [w, h, d] of [
      [2, 0.1, 0.08],
      [0.12, 0.9, 0.12],
      [0.29, 0.16, 2.2],
    ] as const) {
      const { size } = sizeOf(w, h, d, 0.02);
      expect(size?.x).toBeCloseTo(w);
      expect(size?.y).toBeCloseTo(h);
      expect(size?.z).toBeCloseTo(d);
    }
  });

  it('semua normal menghadap keluar', () => {
    const g = bevelBeam(0.3, 0.16, 2, 0.02);
    const position = g.getAttribute('position');
    const normal = g.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      const p = new Vector3().fromBufferAttribute(position, i);
      const n = new Vector3().fromBufferAttribute(normal, i);
      expect(p.dot(n)).toBeGreaterThan(0);
    }
  });

  it('tepi tumpul tidak melebihi penampang yang tipis', () => {
    const { g, size } = sizeOf(1, 0.03, 0.03, 0.05);
    expect(size?.y).toBeCloseTo(0.03);
    expect(g.getAttribute('position').count / 3).toBe(20);
  });
});
