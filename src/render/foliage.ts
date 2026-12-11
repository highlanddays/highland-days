import {
  ClampToEdgeWrapping,
  SRGBColorSpace,
  type Texture,
  DoubleSide,
  MeshLambertMaterial,
  MeshStandardMaterial,
  ShaderChunk,
  Vector4,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { BRUSH, FLOWERS, GRASS, TREE_WIND } from '../config/world';
import { loadKtx2, sizedPath } from './ktx2';
import type { Actor } from '../world/nature/grass';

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

const PETAL_HEAD = `
attribute vec2 aCell;
attribute float aMask;
`;

const PETAL_UV = `
#include <uv_vertex>
#ifdef USE_MAP
vMapUv += aCell * aMask;
#endif
`;

let flowerShared: MeshStandardMaterial | null = null;
let flowerAtlas: Texture | null = null;

export const flowerAtlasTexture = (): Texture | null => flowerAtlas;

export async function loadFlowerAtlas(): Promise<Texture> {
  if (flowerAtlas) return flowerAtlas;
  const texture = await loadKtx2(sizedPath(FLOWERS.atlas.file));
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  flowerAtlas = texture;
  if (flowerShared) {
    flowerShared.map = texture;
    flowerShared.needsUpdate = true;
  }
  return texture;
}

export function flowerMaterial(): MeshStandardMaterial {
  if (flowerShared) return flowerShared;
  const m = new MeshStandardMaterial({
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.75,
    metalness: 0,
    map: flowerAtlas,
    alphaTest: FLOWERS.alphaTest,
  });
  m.name = 'flower';
  m.userData.shared = true;
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `${VERTEX_HEAD}${PETAL_HEAD}${shader.vertexShader
      .replace('#include <begin_vertex>', SWAY)
      .replace('#include <uv_vertex>', PETAL_UV)}`;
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
  brushPart: { value: new Vector4(BRUSH.core, BRUSH.radius, BRUSH.push, BRUSH.sink) },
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

const BRUSH_HEAD = `
uniform vec4 grassActors;
uniform vec4 brushPart;
`;

const BRUSH_PART = `
{
  vec3 bWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
  vec3 bOff = vec3( 0.0 );
  for ( int k = 0; k < 2; k++ ) {
    vec2 bD = bWorld.xz - ( k == 0 ? grassActors.xy : grassActors.zw );
    float bL = length( bD );
    float bK = 1.0 - smoothstep( brushPart.x, brushPart.y, bL );
    bOff.xz += bL > 1e-4 ? bD / bL * bK * brushPart.z : vec2( 0.0 );
    bOff.y = min( bOff.y, -bK * brushPart.w );
  }
  mat3 bBasis = mat3( modelMatrix );
  transformed += transpose( bBasis ) * ( bOff * ${SWAY_ATTRIBUTE}.x ) / max( dot( bBasis[0], bBasis[0] ), 1e-6 );
}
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

export function treeMaterial<T extends MeshStandardMaterial | MeshLambertMaterial>(material: T, sway: boolean, brush = false): T {
  const leaves = isLeafMaterial(material);
  if (!sway && !leaves) return material;
  const parts = sway && brush;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    if (sway) {
      Object.assign(shader.uniforms, uniforms, treeUniforms);
      const body = parts ? TREE_SWAY + BRUSH_PART : TREE_SWAY;
      shader.vertexShader = `${TREE_HEAD}${parts ? BRUSH_HEAD : ''}${shader.vertexShader.replace('#include <begin_vertex>', body)}`;
    }
    if (leaves) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', FRONT);
  };
  const key = `tree:${String(sway)}:${String(leaves)}${parts ? ':brush' : ''}`;
  material.customProgramCacheKey = () => key;
  return material;
}
