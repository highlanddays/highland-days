import { describe, expect, it } from 'vitest';
import { chunkAt, evict, gridOf, keyOf, parseKey, ring, wanted } from './logic';

const g = gridOf(320, 320, 64);
const rule = { radius: 1, preload: 24, keep: 12 };

describe('streaming chunk: logika murni (P1B-09b)', () => {
  it('chunk dari posisi dunia, dijepit di dalam peta', () => {
    expect(g).toEqual({ size: 64, cols: 5, rows: 5 });
    expect(chunkAt(g, 130, 10)).toEqual({ cx: 2, cz: 0 });
    expect(chunkAt(g, -3, 400)).toEqual({ cx: 0, cz: 4 });
    expect(parseKey(keyOf({ cx: 3, cz: 1 }))).toEqual({ cx: 3, cz: 1 });
  });

  it('cincin 3×3 di tengah, terpotong di tepi pulau', () => {
    expect(ring(g, { cx: 2, cz: 2 }, 1)).toHaveLength(9);
    expect(ring(g, { cx: 0, cz: 0 }, 1).map(keyOf).sort()).toEqual(['0:0', '0:1', '1:0', '1:1']);
  });

  it('diam: hanya cincin, terdekat dulu; bergerak: ikut pramuat ke arah gerak', () => {
    const still = wanted(g, 150, 150, 0, 0, rule);
    expect(still).toHaveLength(9);
    expect(keyOf(still[0] ?? { cx: -1, cz: -1 })).toBe('2:2');
    const east = wanted(g, 186, 150, 5, 0, rule).map(keyOf);
    expect(east).toContain('4:2');
    expect(east).toHaveLength(12);
    expect(wanted(g, 150, 150, 5, 0, rule)).toHaveLength(9);
  });

  it('LRU membuang yang paling lama tidak dipakai, tidak pernah yang sedang dibutuhkan', () => {
    const used = new Map([
      ['0:0', 1],
      ['1:0', 5],
      ['2:0', 3],
      ['3:0', 9],
    ]);
    expect(evict(used, 2, new Set())).toEqual(['0:0', '2:0']);
    expect(evict(used, 2, new Set(['0:0']))).toEqual(['2:0', '1:0']);
    expect(evict(used, 8, new Set())).toEqual([]);
  });
});
