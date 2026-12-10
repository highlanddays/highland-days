import { Color, Vector3, type Camera } from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { SKY } from '../config/lighting';

const ANCHOR_UNIFORM = 'uniform float time;';
const ANCHOR_OUT = 'gl_FragColor = vec4( texColor, 1.0 );';

const PATCH_UNIFORM = `${ANCHOR_UNIFORM}
uniform float skyGain;
uniform float dayWeight;
uniform vec3 nightTop;
uniform vec3 nightHorizon;`;

const PATCH_OUT = `vec3 night = mix( nightHorizon, nightTop, pow( smoothstep( 0.0, 0.85, max( direction.y, 0.0 ) ), 0.7 ) );
vec3 day = dayWeight > 0.0 ? texColor * skyGain : night;
gl_FragColor = vec4( dayWeight > 0.0 ? mix( night, day, dayWeight ) : night, 1.0 );`;

export function patchSkyShader(source: string): string {
  if (!source.includes(ANCHOR_UNIFORM) || !source.includes(ANCHOR_OUT)) throw new Error('Shader langit three berubah');
  return source.replace(ANCHOR_UNIFORM, PATCH_UNIFORM).replace(ANCHOR_OUT, PATCH_OUT);
}

export interface SkyLook {
  sun: readonly [number, number, number];
  day: number;
  nightTop: Color;
  nightHorizon: Color;
}

function skyUniforms() {
  const c = SKY.clouds;
  return {
    turbidity: { value: SKY.turbidity },
    rayleigh: { value: SKY.rayleigh },
    mieCoefficient: { value: SKY.mie },
    mieDirectionalG: { value: SKY.mieG },
    sunPosition: { value: new Vector3(0, 1, 0) },
    cloudScale: { value: c.scale },
    cloudSpeed: { value: c.speed },
    cloudCoverage: { value: c.coverage },
    cloudDensity: { value: c.density },
    cloudElevation: { value: c.elevation },
    time: { value: 0 },
    skyGain: { value: SKY.gain },
    dayWeight: { value: 1 },
    nightTop: { value: new Color() },
    nightHorizon: { value: new Color() },
  };
}

function makeSky(shared: ReturnType<typeof skyUniforms>, disc: boolean, radius: number): Sky {
  const sky = new Sky();
  const material = sky.material;
  material.uniforms = { ...shared, showSunDisc: { value: disc ? 1 : 0 } };
  material.fragmentShader = patchSkyShader(material.fragmentShader);
  sky.scale.setScalar(radius);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}

export class PhysicalSky {
  readonly mesh: Sky;
  readonly probe: Sky;
  private readonly uniforms = skyUniforms();

  constructor(radius: number) {
    this.mesh = makeSky(this.uniforms, true, radius);
    this.mesh.name = 'sky';
    this.mesh.userData.dynamic = true;
    this.mesh.onBeforeRender = (_r, _s, camera: Camera) => {
      this.mesh.position.setFromMatrixPosition(camera.matrixWorld);
      this.mesh.updateMatrixWorld();
    };
    this.probe = makeSky(this.uniforms, false, radius);
  }

  apply(look: SkyLook): void {
    const u = this.uniforms;
    u.sunPosition.value.set(...look.sun);
    u.dayWeight.value = look.day;
    u.nightTop.value.copy(look.nightTop);
    u.nightHorizon.value.copy(look.nightHorizon);
  }

  setTime(seconds: number): void {
    this.uniforms.time.value = seconds;
  }

  dispose(): void {
    for (const sky of [this.mesh, this.probe]) {
      sky.geometry.dispose();
      sky.material.dispose();
    }
  }
}
