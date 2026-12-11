import { DoubleSide, MeshLambertMaterial, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { grassUniforms, isLeafMaterial, leafMaterial, setGrassActors, setGrassPush, setGrassTime, treeMaterial } from './foliage';

describe('seragam angin & dorongan', () => {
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

  it('daun semak tersibak pemain: program terpisah memakai posisi aktor, pohon tetap program lama', () => {
    const source = new MeshStandardMaterial({ name: 'shrub', alphaTest: 0.5, side: DoubleSide });
    const brush = treeMaterial(leafMaterial(source), true, true);
    expect(brush.customProgramCacheKey()).toBe('tree:true:true:brush');
    const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <normal_fragment_begin>' };
    brush.onBeforeCompile(shader as never, undefined as never);
    expect(shader.vertexShader).toContain('uniform vec4 grassActors;');
    expect(shader.vertexShader).toContain('brushPart');
    expect(Object.keys(shader.uniforms)).toEqual(expect.arrayContaining(['grassActors', 'brushPart']));
    const tree = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '' };
    treeMaterial(leafMaterial(source), true).onBeforeCompile(tree as never, undefined as never);
    expect(tree.vertexShader).not.toContain('brushPart');
    expect(treeMaterial(leafMaterial(source), false, true).customProgramCacheKey()).toBe('tree:false:true');
  });
});
