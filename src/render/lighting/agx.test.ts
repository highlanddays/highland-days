import { describe, expect, it } from 'vitest';
import { LIGHTING } from '../../config/lighting';
import { agx, beforeAgx, type Rgb } from './agx';
import { lightingAt } from './logic';

const linear = (hex: number): Rgb =>
  [16, 8, 0].map((s) => {
    const c = ((hex >> s) & 0xff) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;

const srgb = (x: number) => 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
const gap = (a: Rgb, b: Rgb) => Math.max(...a.map((x, i) => Math.abs(srgb(x) - srgb(b[i] ?? 0))));

describe('agx (sama dengan shader three.js)', () => {
  it('hitam tetap hampir hitam, abu tengah tetap abu, terang ditekan tidak terpotong kasar', () => {
    expect(agx([0, 0, 0]).every((x) => x < 0.001)).toBe(true);
    const grey = agx([0.18, 0.18, 0.18]);
    expect(Math.abs(grey[0] - grey[1])).toBeLessThan(0.01);
    expect(grey[0]).toBeGreaterThan(0.1);
    expect(grey[0]).toBeLessThan(0.3);
    const bright = agx([8, 8, 8]);
    expect(bright[0]).toBeGreaterThan(0.85);
    expect(bright[0]).toBeLessThanOrEqual(1);
  });

  it('naik monoton terhadap eksposur', () => {
    let prev = -1;
    for (const e of [0.25, 0.5, 1, 2, 4]) {
      const [r] = agx([0.3, 0.2, 0.1], e);
      expect(r).toBeGreaterThan(prev);
      prev = r;
    }
  });
});

describe('beforeAgx (warna langit & kabut tetap seperti disetel setelah AgX)', () => {
  it.each(['skyTop', 'skyHorizon', 'fog'] as const)('%s di semua jam kembali ke warna aslinya (kecuali batas jangkauan AgX)', (field) => {
    let total = 0;
    let count = 0;
    for (let hour = 0; hour < 24; hour += 0.5) {
      const light = lightingAt(hour, LIGHTING.keys);
      const target = linear(light[field]);
      const fixed = gap(agx(beforeAgx(target, light.exposure), light.exposure), target);
      const plain = gap(agx(target, light.exposure), target);
      expect(fixed, `${field} jam ${String(hour)}`).toBeLessThanOrEqual(Math.min(36, plain + 0.5));
      total += fixed;
      count++;
    }
    expect(total / count).toBeLessThan(6);
  });

  it('warna di luar jangkauan AgX tetap terbatas', () => {
    expect(beforeAgx([1, 1, 1]).every((x) => x <= 64)).toBe(true);
    expect(beforeAgx([0, 0, 0]).every((x) => x >= 0)).toBe(true);
  });
});
