import { describe, expect, it } from 'vitest';
import { PROP_ASSETS, STREET_MODELS } from '../../config/world';
import { assetsFor, fenceLayout } from './logic';
import { hangingSign, noticeBoard, parkBench, woodFence } from './street-models';

describe('perabot jalan dari model 3D berlisensi', () => {
  it('bangku, pagar kayu, papan nama & papan pengumuman memuat model 3D, bukan kotak rakitan', () => {
    expect(PROP_ASSETS.bench).toEqual([STREET_MODELS.bench.file]);
    expect(PROP_ASSETS.fence).toEqual([STREET_MODELS.fence.file]);
    expect(PROP_ASSETS.sign).toEqual([STREET_MODELS.sign.file]);
    expect(PROP_ASSETS.bulletin_board).toEqual([STREET_MODELS.notice.file]);
    expect(assetsFor(['bench', 'fence', 'sign', 'bulletin_board'])).toEqual(
      [STREET_MODELS.bench.file, STREET_MODELS.fence.file, STREET_MODELS.notice.file, STREET_MODELS.sign.file].sort(),
    );
  });

  it('tanpa model termuat tidak ada kotak pengganti yang tampil', () => {
    for (const g of [parkBench(), woodFence(6), hangingSign('Taman'), noticeBoard('Kebun Warga')]) expect(g.children).toHaveLength(0);
    expect(woodFence(6).name).toBe('pagar-kayu');
    expect(hangingSign('').name).toBe('papan-nama');
  });

  it('pagar kayu dipecah jadi segmen sepanjang model aslinya, regangan kecil', () => {
    for (const length of [2, 4.5, 7.5, 18]) {
      const { count, stretch, offsets } = fenceLayout(length, STREET_MODELS.fence.segment);
      expect(offsets).toHaveLength(count);
      expect(Math.abs(stretch - 1)).toBeLessThan(0.35);
    }
  });
});
