import { describe, expect, it } from 'vitest';
import { BOATS } from '../../config/world';
import { assetsFor, bobAt } from './logic';

const bob = BOATS.bob;

describe('perahu tertambat (P1B-18b)', () => {
  it('goyangan tetap dalam batas lembut', () => {
    for (let t = 0; t < 60; t += 0.37) {
      const b = bobAt(t, 0.3, bob);
      expect(Math.abs(b.y)).toBeLessThanOrEqual(bob.lift);
      expect(Math.abs(b.roll)).toBeLessThanOrEqual(bob.roll);
      expect(Math.abs(b.pitch)).toBeLessThanOrEqual(bob.pitch);
    }
  });

  it('deterministik dari jam air, tiap perahu beda fase', () => {
    expect(bobAt(12.5, 0.2, bob)).toEqual(bobAt(12.5, 0.2, bob));
    expect(bobAt(12.5, 0.2, bob).y).not.toBeCloseTo(bobAt(12.5, 0.7, bob).y, 3);
    expect(bobAt(3, 0.2, bob).y).not.toBeCloseTo(bobAt(4, 0.2, bob).y, 3);
  });

  it('memuat aset kedua jenis perahu', () => {
    expect(assetsFor(['boat'])).toEqual(BOATS.styles.map((s) => BOATS.models[s].file).sort());
  });
});
