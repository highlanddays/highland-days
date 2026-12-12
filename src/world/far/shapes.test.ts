import { describe, expect, it } from 'vitest';
import { hexRgb, shapesMesh, type Shape } from './shapes';

const base: Shape = { kind: 'house', x: 10, z: 20, y: 1, w: 6, d: 4, h: 5, turn: 0, body: [1, 1, 1], top: [1, 0, 0], eave: 0.6 };

const outward = (s: Shape) => {
  const m = shapesMesh([s]);
  let bad = 0;
  for (let t = 0; t < m.positions.length; t += 9) {
    const cx = ((m.positions[t] ?? 0) + (m.positions[t + 3] ?? 0) + (m.positions[t + 6] ?? 0)) / 3;
    const cy = ((m.positions[t + 1] ?? 0) + (m.positions[t + 4] ?? 0) + (m.positions[t + 7] ?? 0)) / 3;
    const cz = ((m.positions[t + 2] ?? 0) + (m.positions[t + 5] ?? 0) + (m.positions[t + 8] ?? 0)) / 3;
    const dot = (cx - s.x) * (m.normals[t] ?? 0) + (cy - (s.y + s.h / 2)) * (m.normals[t + 1] ?? 0) + (cz - s.z) * (m.normals[t + 2] ?? 0);
    if (dot < 0 && Math.abs(m.normals[t + 1] ?? 0) < 0.99) bad++;
  }
  return { m, bad };
};

describe('siluet bangunan & pohon jauh (P1B-31b1)', () => {
  it('rumah: dinding warna badan, atap limas warna atap, menghadap ke luar', () => {
    const { m, bad } = outward(base);
    expect(m.positions.length / 9).toBe(4 * 2 + 4 + 2);
    expect(bad).toBe(0);
    const ys = m.positions.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeCloseTo(1, 6);
    expect(Math.max(...ys)).toBeCloseTo(6, 6);
    expect(m.colors.slice(0, 3)).toEqual([1, 1, 1]);
    expect(m.colors.slice(-3)).toEqual([1, 0, 0]);
  });

  it('diputar mengikuti rotasi bangunan', () => {
    const turned = shapesMesh([{ ...base, turn: Math.PI / 2 }]);
    const xs = turned.positions.filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(4 * 1.08, 4);
  });

  it('pohon cemara (kerucut) & pohon rindang (gumpalan): batang + tajuk', () => {
    for (const kind of ['cone', 'blob'] as const) {
      const { m, bad } = outward({ ...base, kind, w: 2, d: 2, h: 6 });
      expect(m.positions.length / 9).toBe(6 * 2 + 6 * 2);
      expect(bad).toBe(0);
    }
  });

  it('warna hex jadi RGB 0..1', () => {
    expect(hexRgb('#ff8000')).toEqual([1, 128 / 255, 0]);
  });
});
