import { describe, expect, it } from 'vitest';
import { Keepout, inDisc, insidePolygon, lineDistance, random, scatter, segmentDistance } from '../scripts/world/scatter.ts';

const square: [number, number][] = [
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
];

describe('penyebar isi pulau (P1B-10c3)', () => {
  it('acak berseed: sama tiap panggang, beda antar seed, di [0, 1)', () => {
    const a = random(7);
    const b = random(7);
    const xs = Array.from({ length: 50 }, () => a());
    expect(xs).toEqual(Array.from({ length: 50 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(random(8)()).not.toBe(xs[0]);
  });

  it('jarak ke ruas & garis berliku', () => {
    expect(segmentDistance(5, 3, [0, 0], [10, 0])).toBeCloseTo(3);
    expect(segmentDistance(-4, 3, [0, 0], [10, 0])).toBeCloseTo(5);
    expect(
      lineDistance(10, 5, [
        [0, 0],
        [10, 0],
        [10, 10],
      ]),
    ).toBeCloseTo(0);
    expect(insidePolygon(50, 50, square)).toBe(true);
    expect(insidePolygon(150, 50, square)).toBe(false);
  });

  it('larangan: daratan + jarak pantai, kotak, lingkaran, garis; take menandai tempat terpakai', () => {
    const keep = new Keepout(square, 5)
      .box(40, 40, 10, 10, 1)
      .circle(80, 80, 4)
      .line(
        [
          [20, 0],
          [20, 100],
        ],
        2,
      );
    expect(keep.free(60, 60)).toBe(true);
    expect(keep.free(3, 50)).toBe(false);
    expect(keep.free(45, 45)).toBe(false);
    expect(keep.free(50.5, 45)).toBe(false);
    expect(keep.free(51.5, 45)).toBe(true);
    expect(keep.free(81, 81)).toBe(false);
    expect(keep.free(21, 50)).toBe(false);
    expect(keep.free(60, 60, 0.5)).toBe(true);
    expect(keep.take(60, 60, 2)).toBe(true);
    expect(keep.take(61, 61, 2)).toBe(false);
  });

  it('scatter berhenti di jumlah yang diminta & hanya menerima titik yang lolos', () => {
    const rand = random(3);
    const pts = scatter(rand, 20, inDisc(50, 50, 10), ([x]) => x > 50);
    expect(pts).toHaveLength(20);
    expect(pts.every(([x, z]) => x > 50 && Math.hypot(x - 50, z - 50) <= 10)).toBe(true);
    expect(scatter(rand, 5, inDisc(50, 50, 10), () => false)).toEqual([]);
  });
});
