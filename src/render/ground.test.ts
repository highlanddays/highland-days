import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { NORMAL_BEGIN } from './ground';

describe('shader tanah: batu triplanar (P1B-04b)', () => {
  it('kerangka normal map memakai UV batu triplanar, bukan UV datar tanah', () => {
    expect(ShaderChunk.normal_fragment_begin).toContain('vNormalMapUv');
    expect(NORMAL_BEGIN).not.toBe(ShaderChunk.normal_fragment_begin);
    expect(NORMAL_BEGIN).toMatch(/getTangentFrame\( - vViewPosition, normal,\s*#if defined\( USE_NORMALMAP \)\s*gNormalUv/);
  });
});
