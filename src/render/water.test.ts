import { Vector3, type Vector2, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { WATER } from '../config/world';
import { waterMaterial } from './water';

const compile = () => {
  const shader = {
    uniforms: {},
    vertexShader: '#include <uv_vertex>',
    fragmentShader: '#include <map_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>',
  } as unknown as WebGLProgramParametersWithUniforms;
  waterMaterial().onBeforeCompile(shader, undefined as never);
  return shader;
};

describe('air realistis (P1B-07d1)', () => {
  it('pantulan Fresnel: bening dilihat dari atas, memantul di sudut landai, langit dari peta lingkungan', () => {
    const shader = compile();
    const uniforms = shader.uniforms as Record<string, { value: unknown }>;
    expect((uniforms.waterFresnel?.value as Vector2).x).toBeCloseTo(WATER.look.fresnel.base);
    expect(uniforms.waterReflect?.value).toBeInstanceOf(Vector3);
    expect(shader.fragmentShader).toContain('pow( facing, 5.0 )');
    expect(shader.fragmentShader).toContain('getIBLRadiance');
    expect(shader.fragmentShader).toContain('#ifdef USE_ENVMAP');
  });

  it('warna menurut kedalaman: dangkal tembus pandang, dalam pekat; buih tidak mendominasi', () => {
    expect(WATER.look.clear).toBeLessThan(0.3);
    expect(WATER.opacity).toBeGreaterThan(0.85);
    expect(WATER.foam.amount).toBeLessThan(0.5);
    expect(WATER.foam.cut[0]).toBeGreaterThan(0.5);
    expect(WATER.look.shore.amount).toBeLessThan(0.5);
    expect(WATER.roughness).toBeLessThan(0.1);
  });
});
