import { ShaderChunk } from 'three';
import { SHADOW } from '../config/world';

const NOISY =
  /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;\s*shadow = \(\s*(?:texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \) \)\s*\+?\s*){5}\) \* 0\.2;/;

export function stableShadowChunk(source: string, taps: number = SHADOW.taps): string {
  if (!NOISY.test(source)) throw new Error('Shader bayangan three berubah');
  const n = String(Math.max(1, Math.round(taps)));
  return source.replace(
    NOISY,
    `float shadowSum = 0.0;
				for ( int i = 0; i < ${n}; i ++ ) shadowSum += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, ${n}, 0.0 ) * radius, shadowCoord.z ) );
				shadow = shadowSum / ${n}.0;`,
  );
}

let patched = false;

export function useStableShadows(): void {
  if (patched) return;
  ShaderChunk.shadowmap_pars_fragment = stableShadowChunk(ShaderChunk.shadowmap_pars_fragment);
  patched = true;
}
