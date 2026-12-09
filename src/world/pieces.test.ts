import { describe, expect, it } from 'vitest';
import { terrainPieces } from './build';

describe('medan per potong 32 m supaya culling kamera tepat (P1B-11d)', () => {
  it('chunk 64 m jadi 4 potong yang menutup chunk tepat; tanpa wilayah tetap satu mesh', () => {
    const parts = terrainPieces({ x0: 64, y0: 128, x1: 128, y1: 192 }, 32);
    expect(parts).toEqual([
      { x0: 64, y0: 128, x1: 96, y1: 160 },
      { x0: 96, y0: 128, x1: 128, y1: 160 },
      { x0: 64, y0: 160, x1: 96, y1: 192 },
      { x0: 96, y0: 160, x1: 128, y1: 192 },
    ]);
    expect(terrainPieces({ x0: 0, y0: 0, x1: 40, y1: 20 }, 32)).toHaveLength(2);
    expect(terrainPieces(undefined)).toEqual([undefined]);
  });
});
