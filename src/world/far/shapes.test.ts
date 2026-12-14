import { describe, expect, it } from 'vitest';
import { FAR_VIEW } from '../../config/world';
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

describe('siluet bangunan & pohon jauh (P1B-31b1, P1B-34d)', () => {
  it('rumah: dinding bergradasi gelap ke bawah, deretan jendela kaca per lantai, atap perisai berbubung, menghadap ke luar', () => {
    const { m, bad } = outward(base);
    expect(m.positions.length / 9).toBe(4 * 2 + 6 * 2 + 4 + 2 + 2);
    expect(bad).toBe(0);
    const ys = m.positions.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeCloseTo(1, 6);
    expect(Math.max(...ys)).toBeCloseTo(6, 6);
    expect(m.colors.slice(0, 3)).toEqual([FAR_VIEW.look.plinthShade, FAR_VIEW.look.plinthShade, FAR_VIEW.look.plinthShade]);
    expect(m.colors.slice(-3)).toEqual([FAR_VIEW.look.soffit, 0, 0]);
    const glass = m.colors
      .filter((_, i) => i % 9 === 0)
      .filter((r, t) => r === FAR_VIEW.look.glass[0] && m.colors[t * 9 + 2] === FAR_VIEW.look.glass[2]);
    expect(glass).toHaveLength(12);
    const top = Math.max(...ys);
    const ridge = m.positions.filter((_, i) => i % 3 === 0).filter((_, v) => (m.positions[v * 3 + 1] ?? 0) === top);
    expect(Math.max(...ridge) - Math.min(...ridge)).toBeGreaterThan(1);
  });

  it('diputar mengikuti rotasi bangunan', () => {
    const turned = shapesMesh([{ ...base, turn: Math.PI / 2 }]);
    const xs = turned.positions.filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(4 * FAR_VIEW.look.overhang, 4);
  });

  it('pohon cemara bertingkat & pohon rindang bertajuk bulat (bukan wajik): batang + tajuk, ringan', () => {
    const { crown, pine, trunkSides } = FAR_VIEW.look;
    const counts = { cone: trunkSides * 2 + pine.tiers * pine.sides * 2, blob: trunkSides * 2 + crown.sides * (crown.rings - 1) * 2 };
    for (const kind of ['cone', 'blob'] as const) {
      const { m, bad } = outward({ ...base, kind, w: 2, d: 2, h: 6 });
      expect(m.positions.length / 9).toBe(counts[kind]);
      expect(m.positions.length / 9).toBeLessThanOrEqual(60);
      expect(bad).toBe(0);
    }
    const blob = shapesMesh([{ ...base, kind: 'blob', w: 4, d: 4, h: 6 }]);
    const widths = new Map<number, number>();
    for (let i = 0; i < blob.positions.length; i += 3) {
      const y = Math.round((blob.positions[i + 1] ?? 0) * 10) / 10;
      const r = Math.hypot((blob.positions[i] ?? 0) - base.x, (blob.positions[i + 2] ?? 0) - base.z);
      widths.set(y, Math.max(widths.get(y) ?? 0, r));
    }
    const wide = [...widths.values()].filter((r) => r > 1);
    expect(wide.length).toBeGreaterThanOrEqual(3);
  });

  it('warna hex jadi RGB 0..1', () => {
    expect(hexRgb('#ff8000')).toEqual([1, 128 / 255, 0]);
  });
});
