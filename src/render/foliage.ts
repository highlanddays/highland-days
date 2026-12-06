import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MeshLambertMaterial,
  MeshStandardMaterial,
  ShaderChunk,
  Vector4,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { GRASS, TREE_WIND } from '../config/world';
import type { Actor } from '../world/nature/grass';

export interface ClumpData {
  positions: number[];
  normals: number[];
  colors: number[];
  bend: number[];
  blade: number[];
  indices: number[];
}

type Clump = typeof GRASS.clump;

const frac = (v: number) => v - Math.floor(v);

function bladeColor(base: Color, tip: Color, t: number): [number, number, number] {
  const c = base.clone().lerp(tip, Math.pow(t, 0.8));
  return [c.r, c.g, c.b];
}

export function clumpData(rules: Clump = GRASS.clump, color: Pick<typeof GRASS.color, 'base' | 'tip'> = GRASS.color): ClumpData {
  const out: ClumpData = { positions: [], normals: [], colors: [], bend: [], blade: [], indices: [] };
  const base = new Color(color.base);
  const tip = new Color(color.tip);
  const up = rules.normalUp;
  for (let b = 0; b < rules.blades; b++) {
    const angle = b * 2.39996 + 0.3;
    const ox = Math.cos(angle);
    const oz = Math.sin(angle);
    const r = rules.spread * Math.sqrt((b + 0.5) / rules.blades);
    const height = rules.minHeight + (1 - rules.minHeight) * frac(b * 0.618 + 0.2);
    const lean = rules.lean * (0.6 + 0.4 * frac(b * 0.37 + 0.1));
    const width = rules.width * (0.8 + 0.4 * frac(b * 0.53 + 0.4));
    const order = (b * 3 + 1) % rules.blades;
    const start = out.positions.length / 3;
    for (const t of rules.rows) {
      const cx = ox * (r + lean * t * t * height);
      const cz = oz * (r + lean * t * t * height);
      const cy = height * t * (1 - 0.18 * lean * t);
      const half = t >= 1 ? 0 : (width / 2) * (1 - Math.pow(t, 1.6));
      const points: [number, number, number, number][] =
        t >= 1
          ? [[cx, cy, cz, 0]]
          : [
              [cx + oz * half, cy, cz - ox * half, 1],
              [cx + ox * rules.fold * half, cy, cz + oz * rules.fold * half, 0],
              [cx - oz * half, cy, cz + ox * half, -1],
            ];
      for (const [px, py, pz, side] of points) {
        out.positions.push(px, py, pz);
        const nx = ox * (1 - up) + oz * side * 0.25;
        const nz = oz * (1 - up) - ox * side * 0.25;
        const len = Math.hypot(nx, up, nz);
        out.normals.push(nx / len, up / len, nz / len);
        out.colors.push(...bladeColor(base, tip, t));
        out.bend.push(t);
        out.blade.push((order + 0.5) / rules.blades);
      }
    }
    const rows = rules.rows.length - 1;
    for (let row = 0; row < rows - 1; row++) {
      const a = start + row * 3;
      const n = a + 3;
      out.indices.push(a, a + 1, n + 1, a, n + 1, n, a + 1, a + 2, n + 2, a + 1, n + 2, n + 1);
    }
    const last = start + (rows - 1) * 3;
    const tipIndex = start + rows * 3;
    out.indices.push(last, last + 1, tipIndex, last + 1, last + 2, tipIndex);
  }
  return out;
}

export function clumpGeometry(data: ClumpData = clumpData()): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
  g.setAttribute('normal', new Float32BufferAttribute(data.normals, 3));
  g.setAttribute('color', new Float32BufferAttribute(data.colors, 3));
  g.setAttribute('aBend', new Float32BufferAttribute(data.bend, 1));
  g.setAttribute('aBlade', new Float32BufferAttribute(data.blade, 1));
  g.setIndex(data.indices);
  g.computeBoundingSphere();
  return g;
}

const { wind, part } = GRASS;

const uniforms = {
  grassTime: { value: 0 },
  grassWind: { value: new Vector4(wind.dir[0], wind.dir[1], wind.wave, wind.speed) },
  grassGust: { value: new Vector4(wind.gust.size, wind.gust.speed, wind.gust.amp, wind.amp) },
  grassPart: { value: new Vector4(part.core, part.radius, part.push, part.sink) },
  grassActors: { value: new Vector4(GRASS.far, GRASS.far, GRASS.far, GRASS.far) },
};

let pushing = true;
let lastActors: Actor[] = [];

export const setGrassTime = (time: number): void => {
  uniforms.grassTime.value = time;
};

export function setGrassActors(actors: readonly Actor[]): void {
  lastActors = actors.slice(0, 2);
  const [a, b] = pushing ? lastActors : [];
  uniforms.grassActors.value.set(a?.x ?? GRASS.far, a?.z ?? GRASS.far, b?.x ?? GRASS.far, b?.z ?? GRASS.far);
}

export function setGrassPush(on: boolean): void {
  pushing = on;
  setGrassActors(lastActors);
}

export const grassUniforms = (): { time: number; actors: Actor[]; push: boolean } => {
  const v = uniforms.grassActors.value;
  return {
    time: uniforms.grassTime.value,
    actors: [
      { x: v.x, z: v.y },
      { x: v.z, z: v.w },
    ].filter((a) => a.x < GRASS.far),
    push: pushing,
  };
};

const VERTEX_HEAD = `
uniform float grassTime;
uniform vec4 grassWind;
uniform vec4 grassGust;
uniform vec4 grassPart;
uniform vec4 grassActors;
attribute float aBend;
attribute float aBlade;
attribute vec2 aGrass;
`;

const SWAY = `
#include <begin_vertex>
#ifdef USE_INSTANCING
{
  mat4 gInst = modelMatrix * instanceMatrix;
  vec3 gRoot = gInst[3].xyz;
  if ( aBlade > aGrass.x ) {
    transformed = vec3( 0.0 );
  } else {
    float gAlong = dot( gRoot.xz, grassWind.xy );
    float gG = sin( gAlong * grassGust.x - grassTime * grassGust.y ) * 0.5 + 0.5;
    float gS = sin( gAlong * grassWind.z - grassTime * grassWind.w + aGrass.y ) * grassGust.w + gG * grassGust.z;
    vec2 gOff = grassWind.xy * gS;
    float gSink = 0.0;
    for ( int k = 0; k < 2; k++ ) {
      vec2 gD = gRoot.xz - ( k == 0 ? grassActors.xy : grassActors.zw );
      float gL = length( gD );
      float gK = 1.0 - smoothstep( grassPart.x, grassPart.y, gL );
      gOff += gL > 1e-4 ? gD / gL * gK * grassPart.z : vec2( 0.0 );
      gSink = max( gSink, gK );
    }
    float gH = length( gInst[1].xyz );
    vec3 gWorld = vec3( gOff.x, -gSink * grassPart.w - 0.5 * dot( gOff, gOff ), gOff.y ) * gH * aBend * aBend;
    transformed += inverse( mat3( gInst ) ) * gWorld;
  }
}
#endif
`;

const FRONT = ShaderChunk.normal_fragment_begin.replace(
  'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;',
  'float faceDirection = 1.0;',
);

let shared: MeshStandardMaterial | null = null;

export function grassMaterial(): MeshStandardMaterial {
  if (shared) return shared;
  const m = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.85, metalness: 0 });
  m.name = 'grass';
  m.userData.shared = true;
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `${VERTEX_HEAD}${shader.vertexShader.replace('#include <begin_vertex>', SWAY)}`;
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', FRONT);
  };
  m.customProgramCacheKey = () => 'grass';
  shared = m;
  return m;
}

const PETAL_HEAD = `
attribute vec3 aPetal;
attribute float aMask;
`;

const PETAL_COLOR = `
#include <color_vertex>
vColor.rgb = mix( vColor.rgb, aPetal, aMask );
`;

let flowerShared: MeshStandardMaterial | null = null;

export function flowerMaterial(): MeshStandardMaterial {
  if (flowerShared) return flowerShared;
  const m = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.7, metalness: 0 });
  m.name = 'flower';
  m.userData.shared = true;
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `${VERTEX_HEAD}${PETAL_HEAD}${shader.vertexShader
      .replace('#include <begin_vertex>', SWAY)
      .replace('#include <color_vertex>', PETAL_COLOR)}`;
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', FRONT);
  };
  m.customProgramCacheKey = () => 'flower';
  flowerShared = m;
  return m;
}

const treeUniforms = {
  treeWind: { value: new Vector4(TREE_WIND.speed, TREE_WIND.wave, TREE_WIND.amp, TREE_WIND.gust) },
  treeFlutter: { value: new Vector4(...TREE_WIND.flutterSpeed, TREE_WIND.flutter) },
  treeFlutterScale: { value: TREE_WIND.flutterScale },
};

export const SWAY_ATTRIBUTE = '_sway';

const TREE_HEAD = `
uniform float grassTime;
uniform vec4 grassWind;
uniform vec4 grassGust;
uniform vec4 treeWind;
uniform vec4 treeFlutter;
uniform float treeFlutterScale;
attribute vec2 ${SWAY_ATTRIBUTE};
`;

const TREE_SWAY = `
#include <begin_vertex>
{
  vec3 tRoot = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  float tAlong = dot( tRoot.xz, grassWind.xy );
  float tGust = sin( tAlong * grassGust.x - grassTime * grassGust.y ) * 0.5 + 0.5;
  float tBend = ( sin( grassTime * treeWind.x + tAlong * treeWind.y ) * treeWind.z + tGust * treeWind.w ) * ${SWAY_ATTRIBUTE}.x;
  vec3 tP = ( mat3( modelMatrix ) * position ) * treeFlutterScale;
  float tF = treeFlutter.w * ${SWAY_ATTRIBUTE}.y * ${SWAY_ATTRIBUTE}.x;
  vec3 tOff = vec3(
    grassWind.x * tBend + sin( grassTime * treeFlutter.x + tP.x + tP.y ) * tF,
    sin( grassTime * treeFlutter.y + tP.z ) * tF,
    grassWind.y * tBend + sin( grassTime * treeFlutter.z + tP.y + tP.z ) * tF
  );
  mat3 tBasis = mat3( modelMatrix );
  transformed += transpose( tBasis ) * tOff / max( dot( tBasis[0], tBasis[0] ), 1e-6 );
}
`;

export const isLeafMaterial = (material: Material): boolean => material.alphaTest > 0 && material.side === DoubleSide;

export const leafMaterial = (source: MeshStandardMaterial): MeshLambertMaterial =>
  new MeshLambertMaterial({
    name: source.name,
    map: source.map,
    color: source.color,
    alphaTest: source.alphaTest,
    side: source.side,
    vertexColors: source.vertexColors,
  });

export function treeMaterial<T extends MeshStandardMaterial | MeshLambertMaterial>(material: T, sway: boolean): T {
  const leaves = isLeafMaterial(material);
  if (!sway && !leaves) return material;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    if (sway) {
      Object.assign(shader.uniforms, uniforms, treeUniforms);
      shader.vertexShader = `${TREE_HEAD}${shader.vertexShader.replace('#include <begin_vertex>', TREE_SWAY)}`;
    }
    if (leaves) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', FRONT);
  };
  const key = `tree:${String(sway)}:${String(leaves)}`;
  material.customProgramCacheKey = () => key;
  return material;
}
