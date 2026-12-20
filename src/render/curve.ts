import { Mesh, Points, ShaderMaterial, Vector4, type Material, type Object3D, type WebGLProgramParametersWithUniforms } from 'three';
import { GRAPHICS } from '../config/graphics';
import { stablePasses } from './passes';

const CHUNK = `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 bbWorld = modelMatrix * mvPosition;
vec2 bbDelta = bbWorld.xz - bbCurve.xy;
float bbAlong = dot( bbDelta, bbCurve.zw );
float bbAcross = bbDelta.x * bbCurve.w - bbDelta.y * bbCurve.z;
bbWorld.y -= bbBend.x * ( bbAlong * bbAlong + bbBend.y * bbAcross * bbAcross );
mvPosition = viewMatrix * bbWorld;
gl_Position = projectionMatrix * mvPosition;
`;

const DITHER = `
#include <clipping_planes_fragment>
if ( bbFade < 1.0 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) >= bbFade ) discard;
`;

const MARK = 'bbCurve';

const fades = new WeakMap<Material, { value: number }>();

export function fadeOf(material: Material): { value: number } {
  let fade = fades.get(material);
  if (!fade) {
    fade = { value: 1 };
    fades.set(material, fade);
  }
  return fade;
}

export class WorldCurve {
  private readonly uniforms = {
    bbCurve: { value: new Vector4(0, 0, 0, -1) },
    bbBend: { value: new Vector4(0, GRAPHICS.curve.side, 0, 0) },
  };
  private readonly seen = new WeakSet<Material>();
  private mode: number = GRAPHICS.curve.bend[GRAPHICS.curve.default];
  private flat = false;
  private target = this.mode;
  private current = this.mode;

  get bend(): number {
    return this.current;
  }

  setMode(bend: number): void {
    this.mode = bend;
    this.retarget(false);
  }

  setFlat(flat: boolean, immediate = false): void {
    this.flat = flat;
    this.retarget(immediate);
  }

  private retarget(immediate: boolean): void {
    this.target = this.flat ? 0 : this.mode;
    if (immediate) this.current = this.target;
    this.uniforms.bbBend.value.x = this.current;
  }

  focus(x: number, z: number, dirX: number, dirZ: number): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    this.uniforms.bbCurve.value.set(x, z, dirX / len, dirZ / len);
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-GRAPHICS.curve.ease * dt);
    this.current += (this.target - this.current) * k;
    if (Math.abs(this.target - this.current) < 1e-5) this.current = this.target;
    this.uniforms.bbBend.value.x = this.current;
  }

  attach(root: Object3D): void {
    if (root.userData.curved === true) return;
    if (root instanceof Mesh) stablePasses(root as Mesh);
    if (root instanceof Mesh || root instanceof Points) {
      const material = root.material as Material | Material[];
      const list = Array.isArray(material) ? material : [material];
      for (const material of list) this.patch(material);
    }
    for (const child of root.children) this.attach(child);
    if (root.userData.frozen === true) root.userData.curved = true;
  }

  private patch(material: Material): void {
    if (this.seen.has(material) || material instanceof ShaderMaterial) return;
    this.seen.add(material);
    if (material.customProgramCacheKey().includes(MARK)) return;
    const previous = material.onBeforeCompile.bind(material);
    const uniforms = this.uniforms;
    material.onBeforeCompile = function (this: Material, shader: WebGLProgramParametersWithUniforms, renderer) {
      previous(shader, renderer);
      if (shader.fragmentShader.includes('#include <clipping_planes_fragment>')) {
        shader.uniforms.bbFade = fadeOf(this);
        shader.fragmentShader = `uniform float bbFade;\n${shader.fragmentShader.replace('#include <clipping_planes_fragment>', DITHER)}`;
      }
      if (!shader.vertexShader.includes('#include <project_vertex>')) return;
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = `uniform vec4 ${MARK};\nuniform vec4 bbBend;\n${shader.vertexShader.replace('#include <project_vertex>', CHUNK)}`;
    };
    const key = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => `${key()}|${MARK}`;
    material.needsUpdate = true;
  }
}

export const worldCurve = new WorldCurve();
