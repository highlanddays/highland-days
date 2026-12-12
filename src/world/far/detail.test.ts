import { describe, expect, it } from 'vitest';
import { chunkDetail, rectGap, within } from './detail';

describe('detail per chunk untuk kamera rendah (P1B-31b1)', () => {
  it('jarak titik ke kotak: 0 di dalam, lurus ke sisi, miring ke sudut', () => {
    expect(rectGap(5, 5, 0, 0, 10, 10)).toBe(0);
    expect(rectGap(-3, 5, 0, 0, 10, 10)).toBe(3);
    expect(rectGap(13, 14, 0, 0, 10, 10)).toBe(5);
  });

  it('mode Tetap: semua chunk tampil penuh, medan jauh mati', () => {
    expect(chunkDetail(false, false, 999, { terrain: 28, props: 30 })).toEqual({ show: true, fine: true, far: false });
  });

  it('mode Ikuti: dekat = medan halus, sedang = medan jauh + benda, jauh/di luar cincin = medan jauh saja', () => {
    const rules = { terrain: 28, props: 40 };
    expect(chunkDetail(true, true, 10, rules)).toEqual({ show: true, fine: true, far: false });
    expect(chunkDetail(true, true, 35, rules)).toEqual({ show: true, fine: false, far: true });
    expect(chunkDetail(true, true, 50, rules)).toEqual({ show: false, fine: false, far: true });
    expect(chunkDetail(true, false, 0, rules)).toEqual({ show: false, fine: false, far: true });
  });

  it('benda kecil tampil bila tepinya dalam jangkauan; mode Tetap selalu tampil', () => {
    expect(within(true, 0, 0, 30, 0, 5, 25)).toBe(true);
    expect(within(true, 0, 0, 31, 0, 5, 25)).toBe(false);
    expect(within(false, 0, 0, 999, 0, 0, 1)).toBe(true);
  });
});
