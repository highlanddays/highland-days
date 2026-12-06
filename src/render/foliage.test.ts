import { DoubleSide, MeshLambertMaterial, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { GRASS } from '../config/world';
import {
  clumpData,
  clumpGeometry,
  grassMaterial,
  grassUniforms,
  isLeafMaterial,
  leafMaterial,
  setGrassActors,
  setGrassPush,
  setGrassTime,
  treeMaterial,
} from './foliage';

describe('clumpData', () => {
  const d = clumpData();
  const ys = d.positions.filter((_, i) => i % 3 === 1);

  it('gerumbul bilah 3D: banyak bilah, tiap bilah punya punggung (bukan bidang tipis)', () => {
    const perBlade = (GRASS.clump.rows.length - 1) * 3 + 1;
    expect(d.positions.length / 3).toBe(GRASS.clump.blades * perBlade);
    expect(d.indices.length / 3).toBe(GRASS.clump.blades * 10);
    for (let b = 0; b < GRASS.clump.blades; b++) {
      const at = (k: number) => d.positions.slice((b * perBlade + k) * 3, (b * perBlade + k) * 3 + 3);
      const [l, ridge, r] = [at(0), at(1), at(2)];
      const mid = [((l[0] ?? 0) + (r[0] ?? 0)) / 2, ((l[2] ?? 0) + (r[2] ?? 0)) / 2];
      expect(Math.hypot((ridge[0] ?? 0) - (mid[0] ?? 0), (ridge[2] ?? 0) - (mid[1] ?? 0))).toBeGreaterThan(0.005);
    }
  });

  it('bilah meruncing ke ujung, tinggi bervariasi, pangkal di tanah', () => {
    expect(Math.min(...ys)).toBe(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(1);
    expect(Math.max(...ys)).toBeGreaterThan(0.9);
    const tips = d.bend.map((t, i) => (t === 1 ? ys[i] : null)).filter((y): y is number => y !== null);
    expect(tips).toHaveLength(GRASS.clump.blades);
    expect(Math.max(...tips) - Math.min(...tips)).toBeGreaterThan(0.2);
  });

  it('warna gelap di pangkal, terang di ujung; normal condong ke atas', () => {
    const lum = (i: number) => (d.colors[i * 3] ?? 0) + (d.colors[i * 3 + 1] ?? 0) + (d.colors[i * 3 + 2] ?? 0);
    const base = d.bend.findIndex((t) => t === 0);
    const tip = d.bend.findIndex((t) => t === 1);
    expect(lum(tip)).toBeGreaterThan(lum(base) * 1.5);
    for (let i = 1; i < d.normals.length; i += 3) expect(d.normals[i]).toBeGreaterThan(0.5);
  });

  it('urutan bilah unik supaya gerumbul jarang bisa menyembunyikan sebagian bilah', () => {
    expect(new Set(d.blade).size).toBe(GRASS.clump.blades);
    expect(d.blade.every((b) => b > 0 && b < 1)).toBe(true);
  });

  it('geometri memuat atribut angin & bilah', () => {
    const g = clumpGeometry(d);
    expect(g.getAttribute('aBend').count).toBe(d.bend.length);
    expect(g.getAttribute('aBlade').count).toBe(d.blade.length);
    expect(g.boundingSphere).not.toBeNull();
  });
});

describe('grassMaterial & seragam', () => {
  it('satu material bersama, dua sisi', () => {
    const m = grassMaterial();
    expect(grassMaterial()).toBe(m);
    expect(m.name).toBe('grass');
  });

  it('waktu & pemain diteruskan, dorongan bisa dimatikan', () => {
    setGrassTime(4.5);
    setGrassActors([{ x: 1, z: 2 }]);
    expect(grassUniforms()).toEqual({ time: 4.5, actors: [{ x: 1, z: 2 }], push: true });
    setGrassPush(false);
    expect(grassUniforms().actors).toEqual([]);
    setGrassPush(true);
    expect(grassUniforms().actors).toEqual([{ x: 1, z: 2 }]);
  });
});

describe('material daun pohon', () => {
  it('daun memakai Lambert murah yang tetap memotong alpha, dua sisi, berwarna per ranting & bergoyang', () => {
    const map = new Texture();
    const source = new MeshStandardMaterial({ name: 'leaves', map, alphaTest: 0.5, side: DoubleSide, vertexColors: true });
    const leaf = treeMaterial(leafMaterial(source), true);
    expect(leaf).toBeInstanceOf(MeshLambertMaterial);
    expect(leaf.map).toBe(map);
    expect(leaf.name).toBe('leaves');
    expect(leaf.vertexColors).toBe(true);
    expect(isLeafMaterial(leaf)).toBe(true);
    expect(leaf.customProgramCacheKey()).toBe('tree:true:true');
  });
});
