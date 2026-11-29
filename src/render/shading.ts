import { Color, Mesh, Points, ShaderChunk, Vector4, type Material, type Object3D, type WebGLProgramParametersWithUniforms } from 'three';
import { SHADING } from '../config/lighting';
import { shadingRole, type ShadingRole } from './lighting/logic';

const WRAP = 'saturate( ( dot( geometryNormal, directLight.direction ) + bbShade.x ) / ( 1.0 + bbShade.x ) ) * directLight.color';

const DIFFUSE: Record<'lights_lambert_pars_fragment' | 'lights_physical_pars_fragment', [string, string]> = {
  lights_lambert_pars_fragment: ['vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = ${WRAP};`],
  lights_physical_pars_fragment: [
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
    `reflectedLight.directDiffuse += ${WRAP} * diffuseBRDF * ( 1.0 - F );`,
  ],
};

const RIM = `
#include <emissivemap_fragment>
{
  float bbFacing = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
  float bbEdge = smoothstep( 1.0 - bbShade.z, 1.0, bbFacing );
  totalEmissiveRadiance += bbRim * bbShade.y * bbEdge * mix( vec3( 1.0 ), diffuseColor.rgb, bbShade.w );
}
`;

export class SoftShading {
  private readonly uniforms = {
    bbShade: { value: new Vector4(SHADING.wrap, SHADING.rim.strength, SHADING.rim.width, SHADING.rim.tint) },
    bbRim: { value: new Color('#ffffff') },
  };
  private readonly seen = new WeakMap<Material, ShadingRole>();

  setRim(color: number, strength: number): void {
    this.uniforms.bbRim.value.setHex(color);
    this.uniforms.bbShade.value.y = strength;
  }

  rim(): { color: string; strength: number; wrap: number } {
    return {
      color: `#${this.uniforms.bbRim.value.getHexString()}`,
      strength: this.uniforms.bbShade.value.y,
      wrap: this.uniforms.bbShade.value.x,
    };
  }

  roleOf(material: Material): ShadingRole | null {
    return this.seen.get(material) ?? null;
  }

  attach(root: Object3D): void {
    root.traverse((node) => {
      if (!(node instanceof Mesh) && !(node instanceof Points)) return;
      const material = node.material as Material | Material[];
      for (const m of Array.isArray(material) ? material : [material]) this.patch(m);
    });
  }

  private patch(material: Material): void {
    if (this.seen.has(material)) return;
    const role = shadingRole(material);
    this.seen.set(material, role);
    if (role === 'none') return;
    const previous = material.onBeforeCompile.bind(material);
    const uniforms = this.uniforms;
    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
      previous(shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      let fragment = shader.fragmentShader;
      for (const [chunk, [from, to]] of Object.entries(DIFFUSE) as [keyof typeof DIFFUSE, [string, string]][])
        fragment = fragment.replace(`#include <${chunk}>`, ShaderChunk[chunk].replace(from, to));
      if (role === 'full') fragment = fragment.replace('#include <emissivemap_fragment>', RIM);
      shader.fragmentShader = `uniform vec4 bbShade;\nuniform vec3 bbRim;\n${fragment}`;
    };
    const key = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => `${key()}|shade:${role}`;
    material.needsUpdate = true;
  }
}

export const softShading = new SoftShading();
