import { BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { cloneMaterial } from './material';
import { worldCurve } from './curve';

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

describe('lengkung dunia pada salinan material', () => {
  it('salinan yang sudah membawa patch lengkung tidak dipatch dua kali', () => {
    const source = new MeshStandardMaterial();
    worldCurve.attach(new Mesh(new BufferGeometry(), source));
    const copy = cloneMaterial(source);
    worldCurve.attach(new Mesh(new BufferGeometry(), copy));
    expect(copy.customProgramCacheKey().split('bbCurve')).toHaveLength(2);
  });
});
