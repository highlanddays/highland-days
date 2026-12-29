import { Mesh, Points, ShaderMaterial, type Material, type Object3D, type WebGLProgramParametersWithUniforms } from 'three';
import { stablePasses } from './passes';

const DITHER = `
#include <clipping_planes_fragment>
if ( bbFade < 1.0 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) >= bbFade ) discard;
`;

export const FADE_MARK = 'sceneFade';

const fades = new WeakMap<Material, { value: number }>();

export function fadeOf(material: Material): { value: number } {
  let fade = fades.get(material);
  if (!fade) {
    fade = { value: 1 };
    fades.set(material, fade);
  }
  return fade;
}

export class SceneFade {
  private readonly seen = new WeakSet<Material>();

  attach(root: Object3D): void {
    if (root.userData.faded === true) return;
    if (root instanceof Mesh) stablePasses(root as Mesh);
    if (root instanceof Mesh || root instanceof Points) {
      const material = root.material as Material | Material[];
      const list = Array.isArray(material) ? material : [material];
      for (const material of list) this.patch(material);
    }
    for (const child of root.children) this.attach(child);
    if (root.userData.frozen === true) root.userData.faded = true;
  }

  private patch(material: Material): void {
    if (this.seen.has(material) || material instanceof ShaderMaterial) return;
    this.seen.add(material);
    if (material.customProgramCacheKey().includes(FADE_MARK)) return;
    const previous = material.onBeforeCompile.bind(material);
    material.onBeforeCompile = function (this: Material, shader: WebGLProgramParametersWithUniforms, renderer) {
      previous(shader, renderer);
      if (!shader.fragmentShader.includes('#include <clipping_planes_fragment>')) return;
      shader.uniforms.bbFade = fadeOf(this);
      shader.fragmentShader = `uniform float bbFade;\n${shader.fragmentShader.replace('#include <clipping_planes_fragment>', DITHER)}`;
    };
    const key = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => `${key()}|${FADE_MARK}`;
    material.needsUpdate = true;
  }
}

export const sceneFade = new SceneFade();
