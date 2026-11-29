import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { LIGHTING, SHADING } from '../../config/lighting';
import { lightingAt, rimLight, shadingRole } from './logic';

const mat = (type: string, name = '', userData: Record<string, unknown> = {}) => ({ type, name, userData });

describe('shading lembut & rim light', () => {
  it('rim penuh untuk material berpencahayaan; tanah & air hanya shading lembut; material tanpa cahaya dilewati', () => {
    expect(shadingRole(mat('MeshStandardMaterial'))).toBe('full');
    expect(shadingRole(mat('MeshLambertMaterial'))).toBe('full');
    expect(shadingRole(mat('MeshStandardMaterial', 'ground'))).toBe('soft');
    expect(shadingRole(mat('MeshStandardMaterial', 'water'))).toBe('soft');
    expect(shadingRole(mat('MeshLambertMaterial', '', { rim: false }))).toBe('soft');
    expect(shadingRole(mat('MeshBasicMaterial'))).toBe('none');
    expect(shadingRole(mat('ShaderMaterial'))).toBe('none');
  });

  it('warna rim mengikuti langit: sore lebih hangat dari siang, malam lebih redup, dalam ruangan lembut', () => {
    const noon = rimLight(lightingAt(12.5, LIGHTING.keys), false, SHADING.rim);
    const dusk = rimLight(lightingAt(17.4, LIGHTING.keys), false, SHADING.rim);
    const night = rimLight(lightingAt(22, LIGHTING.keys), false, SHADING.rim);
    const red = (c: number) => (c >> 16) & 0xff;
    const blue = (c: number) => c & 0xff;
    expect(red(dusk.color) - blue(dusk.color)).toBeGreaterThan(red(noon.color) - blue(noon.color));
    expect(night.strength).toBeLessThan(noon.strength);
    expect(noon.strength).toBeCloseTo(SHADING.rim.strength, 1);
    expect(rimLight(lightingAt(12.5, LIGHTING.keys), true, SHADING.rim).strength).toBeCloseTo(SHADING.rim.strength * SHADING.rim.indoor, 5);
  });

  it('potongan shader three.js yang diganti masih ada (aman saat upgrade three)', () => {
    expect(ShaderChunk.lights_lambert_pars_fragment).toContain('vec3 irradiance = dotNL * directLight.color;');
    expect(ShaderChunk.lights_physical_pars_fragment).toContain('reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );');
    expect(ShaderChunk.lights_physical_pars_fragment.split('reflectedLight.directDiffuse += irradiance * diffuseBRDF').length).toBe(2);
  });
});
