import { BoxGeometry, Group, LinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { cloneMaterial } from './material';
import { applyGlow, glowMaterials, glowOf, markGlow, poolTexture, radialFalloff } from './glow';

describe('cahaya malam (P2-03)', () => {
  it('material bertanda glow dikumpulkan sekali & menyala sebanding tingkat malam', () => {
    const glass = markGlow(new MeshStandardMaterial(), { color: '#ffc677', intensity: 0.8 });
    const wall = new MeshStandardMaterial();
    const g = new Group();
    g.add(new Mesh(new BoxGeometry(), glass), new Mesh(new BoxGeometry(), glass), new Mesh(new BoxGeometry(), wall));
    const found = glowMaterials(g);
    expect([...found]).toEqual([glass]);
    applyGlow(found, 1);
    expect(glass.emissiveIntensity).toBeCloseTo(0.8);
    expect(glass.emissive.getHexString()).toBe('ffc677');
    applyGlow(found, 0.5);
    expect(glass.emissiveIntensity).toBeCloseTo(0.4);
    applyGlow(found, 0);
    expect(glass.emissiveIntensity).toBe(0);
    expect(wall.emissiveIntensity).toBe(1);
    expect(wall.emissive.getHexString()).toBe('000000');
  });

  it('tanda glow ikut tersalin saat material diklon (material gabungan tetap menyala)', () => {
    const lens = markGlow(new MeshStandardMaterial(), { color: '#fff1d2', intensity: 2 });
    expect(glowOf(cloneMaterial(lens))).toEqual({ color: '#fff1d2', intensity: 2 });
  });
});

describe('genangan cahaya lampu di tanah', () => {
  it('opasitas mengikuti tingkat malam; siang tidak digambar sama sekali', () => {
    const pool = markGlow(new MeshBasicMaterial({ transparent: true, opacity: 0, visible: false }), { color: '#ffd59a', intensity: 0.5 });
    applyGlow([pool], 1);
    expect([pool.opacity, pool.visible]).toEqual([0.5, true]);
    applyGlow([pool], 0);
    expect([pool.opacity, pool.visible]).toEqual([0, false]);
  });

  it('gradien radial: terang di tengah, nol di tepi', () => {
    const size = 16;
    const data = radialFalloff(size);
    const alpha = (x: number, y: number) => data[(y * size + x) * 4 + 3] ?? -1;
    expect(alpha(8, 8)).toBeGreaterThan(240);
    expect(alpha(0, 8)).toBe(0);
    expect(alpha(0, 0)).toBe(0);
    expect(alpha(4, 8)).toBeLessThan(alpha(8, 8));
  });

  it('genangan cahaya lampu disaring halus, tidak kotak-kotak (P1B-14)', () => {
    const t = poolTexture(16);
    expect(t.magFilter).toBe(LinearFilter);
    expect(t.minFilter).toBe(LinearFilter);
  });
});
