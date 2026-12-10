import { describe, expect, it } from 'vitest';
import { formatRow, pixelStats } from './diagnose';

const pixels = (...rgb: [number, number, number][]) => new Uint8Array(rgb.flatMap(([r, g, b]) => [r, g, b, 255]));

describe('diagnosa layar hitam (P1B-19)', () => {
  it('menghitung kecerahan rata-rata & porsi piksel hitam', () => {
    const s = pixelStats(pixels([0, 0, 0], [255, 255, 255], [0, 0, 0], [2, 1, 0]), 1);
    expect(s.black).toBe(0.75);
    expect(s.mean).toBeCloseTo(255 / 4 + (0.2126 * 2 + 0.7152) / 4, 3);
  });

  it('melompati piksel sesuai langkah & aman untuk buffer kosong', () => {
    expect(pixelStats(pixels([0, 0, 0], [255, 255, 255]), 2)).toEqual({ mean: 0, black: 1 });
    expect(pixelStats(new Uint8Array(0))).toEqual({ mean: 0, black: 1 });
  });

  it('baris laporan rapi untuk dibaca dari screenshot HP', () => {
    expect(formatRow({ name: 'normal', mean: 12.345, black: 0.987 })).toBe('normal           terang   12.3  hitam  99%');
  });
});
