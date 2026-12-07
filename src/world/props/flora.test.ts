import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { POT } from '../../config/world';
import { petalShades, potProfile } from './flora';

describe('pot tanah liat & bunga (P1B-07a3b)', () => {
  it('profil pot: dasar lebih sempit dari mulut, bibir pot menonjol keluar, tinggi sesuai config', () => {
    const p = potProfile();
    const radii = p.map((v) => v.x);
    expect(p[0]?.y).toBe(0);
    expect(Math.max(...p.map((v) => v.y))).toBeCloseTo(POT.height);
    expect(p[1]?.x).toBe(POT.bottom);
    expect(Math.max(...radii)).toBeCloseTo(POT.top + POT.lip);
    expect(POT.bottom).toBeLessThan(POT.top);
    for (let i = 1; i < 4; i++) expect(p[i + 1]?.y ?? 0).toBeGreaterThanOrEqual(p[i]?.y ?? 0);
  });

  it('kelopak bergradasi: pangkal lebih gelap, ujung lebih terang dari warna bunga', () => {
    const { light, base, dark } = petalShades('#e04a5a');
    const l = (hex: string) => new Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l;
    expect(l(dark)).toBeLessThan(l(base));
    expect(l(light)).toBeGreaterThan(l(base));
    expect(base).toBe('#e04a5a');
  });
});
