import { BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { cloneMaterial } from './material';
import { FADE_MARK, sceneFade } from './fade';

describe('cloneMaterial', () => {
  it('salinan material tetap membawa patch shader (angin, daun dua sisi) yang hilang kalau memakai clone() biasa', () => {
    const source = new MeshStandardMaterial({ roughness: 0.9 });
    let patched = 0;
    source.onBeforeCompile = () => {
      patched++;
    };
    source.customProgramCacheKey = () => 'pohon';
    expect(source.clone().customProgramCacheKey()).not.toBe('pohon');
    const copy = cloneMaterial(source);
    expect(copy).not.toBe(source);
    expect(copy.roughness).toBe(0.9);
    copy.onBeforeCompile({} as never, {} as never);
    expect(patched).toBe(1);
    expect(copy.customProgramCacheKey()).toBe('pohon');
  });

  it('material tanpa patch disalin apa adanya', () => {
    const copy = cloneMaterial(new MeshStandardMaterial({ color: '#336633' }));
    expect(Object.hasOwn(copy, 'onBeforeCompile')).toBe(false);
    expect(copy.color.getHexString()).toBe('336633');
  });
});

describe('pudar halus pada salinan material', () => {
  it('salinan yang sudah membawa patch pudar tidak dipatch dua kali', () => {
    const source = new MeshStandardMaterial();
    sceneFade.attach(new Mesh(new BufferGeometry(), source));
    const copy = cloneMaterial(source);
    sceneFade.attach(new Mesh(new BufferGeometry(), copy));
    expect(copy.customProgramCacheKey().split(FADE_MARK)).toHaveLength(2);
  });
});

describe('dunia tidak lagi dilengkungkan (P1B-46)', () => {
  it('shader vertex dibiarkan apa adanya, hanya fragmen yang mendapat pudar halus', () => {
    const material = new MeshStandardMaterial();
    sceneFade.attach(new Mesh(new BufferGeometry(), material));
    const vertex = 'void main() {\n#include <project_vertex>\n}';
    const fragment = 'void main() {\n#include <clipping_planes_fragment>\n}';
    const shader = { vertexShader: vertex, fragmentShader: fragment, uniforms: {} as Record<string, unknown> };
    material.onBeforeCompile(shader as never, {} as never);
    expect(shader.vertexShader).toBe(vertex);
    expect(shader.uniforms).not.toHaveProperty('bbCurve');
    expect(shader.fragmentShader).toContain('bbFade');
    expect(shader.uniforms).toHaveProperty('bbFade');
  });
});
