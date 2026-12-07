import { ShaderChunk, type CompressedArrayTexture, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { GROUND, GROUND_LAYERS } from '../config/ground';
import { groundMaterial, NORMAL_BEGIN, organicMask, type GroundTextures } from './ground';

describe('shader tanah: batu triplanar (P1B-04b)', () => {
  it('kerangka normal map memakai UV batu triplanar, bukan UV datar tanah', () => {
    expect(ShaderChunk.normal_fragment_begin).toContain('vNormalMapUv');
    expect(NORMAL_BEGIN).not.toBe(ShaderChunk.normal_fragment_begin);
    expect(NORMAL_BEGIN).toMatch(/getTangentFrame\( - vViewPosition, normal,\s*#if defined\( USE_NORMALMAP \)\s*gNormalUv/);
  });
});

describe('shader tanah: tekstur alami tidak tampak berulang (P1B-07a4a)', () => {
  it('hanya lapisan alami yang diberi variasi; lantai, aspal & batu tidak', () => {
    const mask = organicMask();
    GROUND_LAYERS.forEach((layer, i) => {
      expect(((mask >> i) & 1) === 1).toBe((GROUND.organic as readonly string[]).includes(layer));
    });
    expect((mask >> GROUND_LAYERS.indexOf('grass')) & 1).toBe(1);
    expect((mask >> GROUND_LAYERS.indexOf('ceramic')) & 1).toBe(0);
  });

  it('dicampur salinan diputar & variasi warna skala besar yang tetap di sekitar warna asli', () => {
    const texture = { image: { depth: GROUND_LAYERS.length } } as unknown as CompressedArrayTexture;
    const textures: GroundTextures = { albedo: texture, normal: texture, orm: texture };
    const material = groundMaterial(textures);
    const shader = {
      uniforms: {},
      vertexShader: ShaderChunk.meshphysical_vert,
      fragmentShader: ShaderChunk.meshphysical_frag,
    } as unknown as WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, undefined as never);
    expect(shader.fragmentShader).toContain('groundDetailUv()');
    expect(shader.fragmentShader).toContain('groundTint');
    expect(shader.fragmentShader).not.toMatch(/\bvec3 flat\b/);
    expect(shader.uniforms.groundOrganic?.value).toBe(organicMask());
    const { dark, light, detail } = GROUND.macro;
    for (const v of [...dark, ...light]) expect(Math.abs(v - 1)).toBeLessThanOrEqual(0.15);
    expect(detail.turn).toBeGreaterThan(0.3);
    expect(detail.scale).not.toBe(1);
  });
});
