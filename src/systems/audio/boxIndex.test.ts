import { describe, expect, it } from 'vitest';
import { BoxIndex, nearest, waterBoxes, type Box } from './logic';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('BoxIndex: sumber suara terdekat tanpa memeriksa semua petak tiap frame (P1B-22b2)', () => {
  it('hasil sama persis dengan pencarian lama untuk ribuan titik acak, di dalam & di luar sebaran', () => {
    const r = rng(7);
    for (const cell of [4, 8, 16]) {
      const boxes: Box[] = Array.from({ length: 400 }, () => ({ x: r() * 300, y: r() * 200, w: 0.5 + r() * 4, h: 0.5 + r() * 4 }));
      const index = new BoxIndex(boxes, cell);
      for (let k = 0; k < 2000; k++) {
        const x = -60 + r() * 420;
        const y = -60 + r() * 320;
        expect(index.nearest(x, y)).toBe(nearest(x, y, boxes));
      }
    }
  });

  it('petak air satu-satu (seperti laut & sungai) & kumpulan kecil: tetap sama persis', () => {
    const W = 120;
    const terrain = Array.from({ length: W * W }, (_, i) => {
      const x = i % W;
      const y = Math.floor(i / W);
      return y > 90 || Math.abs(x - 40 - Math.sin(y / 9) * 8) < 2 ? 'water' : 'grass';
    });
    const boxes = waterBoxes({ width: W, terrain });
    const index = new BoxIndex(boxes, 8);
    const r = rng(3);
    for (let k = 0; k < 1500; k++) {
      const x = r() * W;
      const y = r() * W;
      expect(index.nearest(x, y)).toBe(nearest(x, y, boxes));
    }
    const one = new BoxIndex([{ x: 10, y: 10, w: 1, h: 1 }], 8);
    expect(one.nearest(0, 0)).toBe(nearest(0, 0, [{ x: 10, y: 10, w: 1, h: 1 }]));
    expect(one.nearest(10.5, 10.5)).toBe(0);
  });

  it('tanpa sumber: Infinity, sama seperti pencarian lama', () => {
    expect(new BoxIndex([], 8).nearest(5, 5)).toBe(Infinity);
    expect(nearest(5, 5, [])).toBe(Infinity);
  });
});
