import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { SHADOW } from '../config/world';
import { stableShadowChunk, useStableShadows } from './shadows';

const pcf = (chunk: string) => {
  const start = chunk.indexOf('float getShadow( sampler2DShadow');
  return chunk.slice(start, chunk.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', start));
};

describe('tepi bayangan stabil tanpa noise layar (P1B-21b)', () => {
  it('bayangan PCF matahari tidak lagi diputar noise posisi piksel, sampel tetap & lebih rapat', () => {
    const original = pcf(ShaderChunk.shadowmap_pars_fragment);
    expect(original).toContain('interleavedGradientNoise( gl_FragCoord.xy )');
    const body = pcf(stableShadowChunk(ShaderChunk.shadowmap_pars_fragment));
    expect(body).not.toContain('interleavedGradientNoise');
    expect(body).toContain(`i < ${String(SHADOW.taps)}; i ++`);
    expect(body).toContain(`vogelDiskSample( i, ${String(SHADOW.taps)}, 0.0 )`);
    expect(body).toContain(`shadowSum / ${String(SHADOW.taps)}.0`);
    expect(SHADOW.taps).toBeGreaterThan(5);
  });

  it('gagal keras kalau shader three berubah (tidak diam-diam kembali berkedip)', () => {
    expect(() => stableShadowChunk('void main() {}')).toThrow('Shader bayangan three berubah');
  });

  it('dipasang sekali ke ShaderChunk sebelum shader disusun', () => {
    useStableShadows();
    useStableShadows();
    expect(pcf(ShaderChunk.shadowmap_pars_fragment)).not.toContain('interleavedGradientNoise');
  });
});
