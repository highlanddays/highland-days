import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, UniformsLib, UniformsUtils, Vector4 } from 'three';
import { WATERFALL } from '../../config/world';
import { waterSkyUniform } from '../../render/water';

const F = WATERFALL;

const VERTEX = `
attribute vec4 aFlow;
varying vec4 vFlow;
varying vec2 vAcross;
#include <fog_pars_vertex>
void main() {
  vFlow = aFlow;
  vAcross = uv;
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = `
uniform vec3 waterSky;
uniform vec3 fallTint;
uniform float fallTime;
uniform vec4 fallLook;
varying vec4 vFlow;
varying vec2 vAcross;
#include <common>
#include <fog_pars_fragment>
float fallHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float fallNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( fallHash( i ), fallHash( i + vec2( 1.0, 0.0 ) ), u.x ), mix( fallHash( i + vec2( 0.0, 1.0 ) ), fallHash( i + 1.0 ), u.x ), u.y );
}
void main() {
  float x = vAcross.x;
  float s = vAcross.y;
  float foam;
  float alpha;
  if ( vFlow.w < 0.5 ) {
    float run = s - fallTime * fallLook.x;
    float broad = fallNoise( vec2( x * 2.6, run * 1.1 ) );
    float strands = fallNoise( vec2( x * 11.0 + broad * 1.5, run * 1.7 ) );
    float fine = fallNoise( vec2( x * 27.0, run * 3.1 + 9.0 ) );
    float streak = broad * 0.35 + strands * 0.45 + fine * 0.2;
    foam = smoothstep( 0.4, 0.78, streak + vFlow.y * 0.28 );
    float edge = smoothstep( 0.0, 0.16, vFlow.x - ( 1.0 - fallNoise( vec2( x * 3.0, run * 1.4 + 3.0 ) ) ) * 0.12 );
    alpha = mix( fallLook.y, fallLook.z, foam ) * edge * vFlow.z;
  } else {
    float r = vFlow.x;
    float a = fallNoise( vAcross * 2.4 + vec2( 0.0, -fallTime * 0.7 ) );
    float b = fallNoise( vAcross * 6.5 + vec2( fallTime * 0.35, -fallTime * 1.1 ) );
    float ripple = 0.5 + 0.5 * sin( r * 15.0 - fallTime * 5.0 + a * 4.0 );
    float body = a * 0.45 + b * 0.4 + ripple * 0.15;
    foam = smoothstep( 0.18 + r * 0.5, 0.42 + r * 0.52, body );
    alpha = foam * ( 1.0 - smoothstep( 0.45, 1.0, r ) ) * fallLook.z;
  }
  if ( alpha < 0.01 ) discard;
  float light = dot( waterSky, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 shade = mix( waterSky, vec3( light ), 0.5 ) * fallLook.w;
  gl_FragColor = vec4( shade * mix( fallTint * 0.72, vec3( 1.0 ), foam ), alpha );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

const clock = { value: 0 };
export const setFallTime = (time: number): void => {
  clock.value = time;
};

const materials = new Map<string, ShaderMaterial>();

function fallMaterial(tint: string): ShaderMaterial {
  let material = materials.get(tint);
  if (!material) {
    material = new ShaderMaterial({
      name: 'waterfall',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      fog: true,
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        fallTint: { value: new Color(tint) },
        fallLook: { value: new Vector4(F.flow, F.opacity[0], F.opacity[1], F.light) },
      },
    });
    material.uniforms.fallTime = clock;
    material.uniforms.waterSky = waterSkyUniform;
    materials.set(tint, material);
  }
  return material;
}

export interface FallShape {
  width: number;
  top: number;
  bottom: number;
  reach: number;
}

const wobble = (x: number): number => Math.sin(x * 5.3 + 1.7) * 0.6 + Math.sin(x * 11.9) * 0.4;

export function fallGeometry({ width, top, bottom, reach }: FallShape): BufferGeometry {
  const height = top - bottom;
  const position: number[] = [];
  const uv: number[] = [];
  const flow: number[] = [];
  const index: number[] = [];
  const grid = (cols: number, rows: number, put: (i: number, j: number) => void) => {
    const first = position.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) put(i / cols, j / rows);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = first + j * (cols + 1) + i;
        index.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
      }
  };
  const lead = F.lead / Math.sqrt(height);
  const cols = Math.max(4, Math.ceil(width / F.cell));
  grid(cols, F.rows, (i, j) => {
    const x = (i - 0.5) * width;
    const u = j * (1 + lead) - lead;
    const fall = Math.max(0, u);
    const throwing = reach * (1 + wobble(x) * F.wobble * fall);
    const out = u < 0 ? u * Math.sqrt(height) : throwing * fall;
    position.push(x * (1 + 0.05 * fall), top + 0.015 - (height + 0.04) * fall * fall, out);
    uv.push(x, u * Math.sqrt(height) * F.stretch);
    flow.push(Math.min(i, 1 - i) * 2 * Math.min(1, width), fall, Math.min(1, j * F.rows * 0.5), 0);
  });
  const [halfX, halfZ] = [width / 2 + F.pool.side, F.pool.reach];
  grid(12, 12, (i, j) => {
    const [px, pz] = [i * 2 - 1, j * 2 - 1];
    position.push(px * halfX, bottom + 0.03, reach * 0.9 + (pz + 0.35) * halfZ);
    uv.push(px * halfX, pz * halfZ);
    flow.push(Math.hypot(px, pz), 0, 0, 1);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('aFlow', new BufferAttribute(new Float32Array(flow), 4));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

export function fallMesh(shape: FallShape, tint: string): Mesh<BufferGeometry, ShaderMaterial> {
  const mesh = new Mesh(fallGeometry(shape), fallMaterial(tint));
  mesh.name = 'waterfall';
  mesh.renderOrder = 3;
  return mesh;
}
