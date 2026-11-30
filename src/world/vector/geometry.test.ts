import { describe, expect, it } from 'vitest';
import { insidePolygon, lineDistance, signedDistance, smoothstep, type Point } from './geometry';

const square: Point[] = [
  [0, 0],
  [4, 0],
  [4, 4],
  [0, 4],
];

describe('geometri vektor', () => {
  it('titik di dalam/luar poligon (termasuk poligon cekung)', () => {
    expect(insidePolygon(square, 2, 2)).toBe(true);
    expect(insidePolygon(square, 5, 2)).toBe(false);
    const ell: Point[] = [
      [0, 0],
      [4, 0],
      [4, 1],
      [1, 1],
      [1, 4],
      [0, 4],
    ];
    expect(insidePolygon(ell, 0.5, 3)).toBe(true);
    expect(insidePolygon(ell, 3, 3)).toBe(false);
  });
  it('jarak bertanda: positif di dalam, negatif di luar, nol di tepi', () => {
    expect(signedDistance(square, 2, 2)).toBeCloseTo(2);
    expect(signedDistance(square, 2, -1.5)).toBeCloseTo(-1.5);
    expect(signedDistance(square, 6, 7)).toBeCloseTo(-Math.hypot(2, 3));
    expect(Math.abs(signedDistance(square, 4, 2))).toBeCloseTo(0);
  });
  it('jarak ke garis (setapak) diukur ke ruas terdekat, termasuk ujungnya', () => {
    const path: Point[] = [
      [0, 0],
      [10, 0],
      [10, 10],
    ];
    expect(lineDistance(path, 5, 2)).toBeCloseTo(2);
    expect(lineDistance(path, 12, 5)).toBeCloseTo(2);
    expect(lineDistance(path, -3, 4)).toBeCloseTo(5);
    expect(lineDistance(path, 0, -10)).toBeCloseTo(10);
  });
  it('smoothstep', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5);
  });
});
