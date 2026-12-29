import { describe, expect, it } from 'vitest';
import { CellPages, cellOf, flat } from './pages';

const vertex = () => new CellPages({ cols: 8, rows: 8, per: 4, depth: 1, vertex: true }, (n) => new Float32Array(n));
const page = (base: number) => Float32Array.from({ length: 25 }, (_, k) => base + k);

describe('data sel per halaman chunk (P1B-37a2a)', () => {
  it('menulis & membaca per halaman, sel di luar halaman termuat bernilai nol', () => {
    const p = vertex();
    p.write(1, 0, page(100), 5, 5);
    expect(p.get(5, 1)).toBe(100 + 1 * 5 + 1);
    expect(p.get(1, 1)).toBe(0);
    expect(p.get(5, 6)).toBe(0);
    expect(p.size).toBe(1);
    expect(p.bytes).toBe(25 * 4);
  });

  it('titik di tepi bersama dibaca dari halaman tetangga kalau halamannya sendiri belum dimuat', () => {
    const p = vertex();
    p.write(0, 0, page(0), 5, 5);
    expect(p.get(4, 2)).toBe(2 * 5 + 4);
    p.write(1, 0, page(500), 5, 5);
    expect(p.get(4, 2)).toBe(500 + 2 * 5);
    p.drop(1, 0);
    expect(p.get(4, 2)).toBe(14);
    expect(p.has(1, 0)).toBe(false);
  });

  it('halaman sel (bukan titik sudut) tidak saling berbagi tepi; banyak kanal per sel', () => {
    const p = new CellPages({ cols: 8, rows: 8, per: 4, depth: 3, vertex: false }, (n) => new Uint8Array(n));
    p.write(
      1,
      1,
      Uint8Array.from({ length: 48 }, (_, k) => k),
      4,
      4,
    );
    expect(p.get(4, 4, 2)).toBe(2);
    expect(p.get(5, 4, 0)).toBe(3);
    expect(p.get(3, 4, 0)).toBe(0);
  });

  it('chunk tepi yang lebih kecil dari halaman tetap tertulis pas', () => {
    const p = new CellPages({ cols: 6, rows: 6, per: 4, depth: 1, vertex: true }, (n) => new Float32Array(n));
    p.write(
      1,
      1,
      Float32Array.from({ length: 9 }, (_, k) => k + 1),
      3,
      3,
    );
    expect(p.get(6, 6)).toBe(9);
    expect(p.get(4, 4)).toBe(1);
  });

  it('cellOf membaca array datar dan halaman dengan cara yang sama; flat menolak halaman', () => {
    const flatData = Float32Array.from({ length: 81 }, (_, k) => k);
    const p = vertex();
    for (let cz = 0; cz < 2; cz++)
      for (let cx = 0; cx < 2; cx++) {
        const src = new Float32Array(25);
        for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) src[j * 5 + i] = (cz * 4 + j) * 9 + cx * 4 + i;
        p.write(cx, cz, src, 5, 5);
      }
    for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) expect(cellOf(p, 9, 1, i, j)).toBe(cellOf(flatData, 9, 1, i, j));
    expect(flat(flatData)).toBe(flatData);
    expect(() => flat(p)).toThrow('per halaman');
  });
});
