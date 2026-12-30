import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Sphere,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { SPRING } from '../../config/world';
import { visibleCount } from '../nature/grass';
import { waterSkyUniform } from '../../render/water';
import type { Plume } from './spring';

const S = SPRING.steam;

const VERTEX = `
attribute vec3 aAt;
attribute vec3 aSeed;
attribute vec2 aPace;
uniform float steamTime;
uniform vec4 steamRise;
uniform vec4 steamShape;
varying vec2 vCorner;
varying float vAlpha;
varying float vSeed;
#include <fog_pars_vertex>
void main() {
  float t = fract( steamTime * aPace.y / steamRise.x + aSeed.x );
  float size = mix( steamShape.x, steamShape.y, sqrt( t ) ) * aSeed.y;
  float a = aSeed.z + t * 0.9;
  vec3 at = aAt;
  at.y += steamRise.w * min( 1.0, aPace.x ) + t * steamRise.y * aPace.x;
  at.xz += vec2( 1.0, 0.45 ) * t * t * steamRise.z * aPace.x + vec2( sin( t * 5.0 + aSeed.z ), cos( t * 4.0 + aSeed.z ) ) * 0.18 * min( 1.0, aSeed.y );
  vec4 mvPosition = viewMatrix * vec4( at, 1.0 );
  mvPosition.xy += position.xy * size;
  float away = -mvPosition.z;
  vAlpha = smoothstep( 0.0, 0.22, t ) * ( 1.0 - smoothstep( 0.35, 1.0, t ) );
  vAlpha *= smoothstep( steamShape.z, steamShape.w, away );
  vCorner = mat2( cos( a ), sin( a ), -sin( a ), cos( a ) ) * position.xy * 2.0;
  vSeed = aSeed.z * 7.0;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = `
uniform vec3 waterSky;
uniform vec2 steamLook;
uniform float steamTime;
varying vec2 vCorner;
varying float vAlpha;
varying float vSeed;
#include <common>
#include <fog_pars_fragment>
float steamHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float steamNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( steamHash( i ), steamHash( i + vec2( 1.0, 0.0 ) ), u.x ), mix( steamHash( i + vec2( 0.0, 1.0 ) ), steamHash( i + 1.0 ), u.x ), u.y );
}
void main() {
  float r = length( vCorner );
  float body = 1.0 - smoothstep( 0.0, 1.0, r );
  vec2 q = vCorner * 1.6 + vSeed + vec2( 0.0, -steamTime * 0.12 );
  float wisps = steamNoise( q ) * 0.65 + steamNoise( q * 2.3 + 4.7 ) * 0.35;
  float alpha = body * smoothstep( 0.22, 0.85, wisps + body * 0.3 ) * vAlpha * steamLook.x;
  if ( alpha < 0.004 ) discard;
  float light = dot( waterSky, vec3( 0.2126, 0.7152, 0.0722 ) );
  gl_FragColor = vec4( mix( waterSky, vec3( light ), 0.55 ) * steamLook.y, alpha );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

const corner = new PlaneGeometry(1, 1);

export class SteamView {
  readonly object: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly clock = { value: 0 };
  private built = '';
  private total = 0;

  constructor() {
    const material = new ShaderMaterial({
      name: 'steam',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        steamRise: { value: new Vector4(S.life, S.rise, S.drift, S.lift) },
        steamShape: { value: new Vector4(S.size[0], S.size[1], S.near[0], S.near[1]) },
        steamLook: { value: new Vector2(S.opacity, S.light) },
      },
    });
    material.uniforms.steamTime = this.clock;
    material.uniforms.waterSky = waterSkyUniform;
    this.object = new Mesh(new InstancedBufferGeometry(), material);
    this.object.name = 'steam';
    this.object.renderOrder = 4;
    this.object.visible = false;
  }

  build(plumes: readonly Plume[]): boolean {
    const id = JSON.stringify(plumes);
    if (id === this.built) return false;
    this.built = id;
    this.total = plumes.length;
    this.object.geometry.dispose();
    const g = new InstancedBufferGeometry();
    g.index = corner.index;
    g.setAttribute('position', corner.getAttribute('position'));
    g.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(plumes.flatMap((p) => [p.x, p.y, p.z])), 3));
    g.setAttribute('aSeed', new InstancedBufferAttribute(new Float32Array(plumes.flatMap((p) => [p.phase, p.size, p.spin])), 3));
    g.setAttribute('aPace', new InstancedBufferAttribute(new Float32Array(plumes.flatMap((p) => [p.rise, p.pace])), 2));
    g.instanceCount = this.total;
    g.boundingSphere = new Sphere();
    if (plumes.length > 0) {
      g.boundingSphere.setFromPoints(plumes.map((p) => new Vector3(p.x, p.y + S.rise / 2, p.z)));
      const [rise, size] = [Math.max(...plumes.map((p) => p.rise)), Math.max(...plumes.map((p) => p.size))];
      g.boundingSphere.radius += (S.rise + S.drift) * rise + S.size[1] * size;
    }
    this.object.geometry = g;
    this.object.visible = this.total > 0;
    return this.total > 0;
  }

  update(time: number, focus: { x: number; z: number } | null, density: number): void {
    this.clock.value = time;
    const { geometry } = this.object;
    const ball = geometry.boundingSphere;
    this.object.visible =
      this.total > 0 && (!focus || !ball || Math.hypot(ball.center.x - focus.x, ball.center.z - focus.z) - ball.radius < S.far);
    geometry.instanceCount = visibleCount(this.total, density);
  }

  count(): number {
    return this.object.visible ? this.object.geometry.instanceCount : 0;
  }
}
