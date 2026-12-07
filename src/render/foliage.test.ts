import { DoubleSide, MeshLambertMaterial, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import {
  grassMaterial,
  grassUniforms,
  isLeafMaterial,
  leafMaterial,
  setGrassActors,
  setGrassPush,
  setGrassTime,
  treeMaterial,
} from './foliage';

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
