import { CompressedArrayTexture, DataTexture, MeshStandardMaterial, ShaderChunk, Vector2, Vector3, Vector4 } from 'three';
import { GROUND, GROUND_LAYERS } from '../config/ground';
import { TERRAIN_SHAPE } from '../config/world';
import { loadKtx2, sizedPath } from './ktx2';
import { SWASH_APPLY, SWASH_COMMON, SWASH_HEAD, SWASH_ROUGH, swashUniforms } from './swash';

export interface GroundTextures {
  albedo: CompressedArrayTexture;
  normal: CompressedArrayTexture;
  orm: CompressedArrayTexture;
}

async function loadArray(base: string): Promise<CompressedArrayTexture> {
  const texture = await loadKtx2(sizedPath(base));
  if (!(texture instanceof CompressedArrayTexture)) throw new Error(`Tekstur ${base} bukan array`);
  return texture;
}

let loading: Promise<GroundTextures> | null = null;

export function groundTextures(): Promise<GroundTextures> {
  loading ??= Promise.all([loadArray(GROUND.files.albedo), loadArray(GROUND.files.normal), loadArray(GROUND.files.orm)]).then(
    ([albedo, normal, orm]) => {
      if (albedo.image.depth !== GROUND_LAYERS.length) throw new Error('Jumlah lapisan tekstur tanah tidak cocok');
      return { albedo, normal, orm };
    },
  );
  return loading;
}

const placeholder = (): DataTexture => {
  const t = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};

const VERTEX_HEAD = `
attribute vec4 aLayers;
attribute vec4 aWeights;
flat varying vec4 vLayers;
varying vec4 vWeights;
varying vec2 vGroundUv;
varying vec3 vRockPos;
varying vec3 vRockNormal;
`;

const FRAGMENT_HEAD = `
precision highp sampler2DArray;
uniform sampler2DArray groundAlbedo;
uniform sampler2DArray groundNormal;
uniform sampler2DArray groundOrm;
uniform float groundSharp;
uniform float groundRock;
uniform vec3 groundRockLook;
uniform int groundOrganic;
uniform vec2 groundMacroScale;
uniform vec3 groundMacroDark;
uniform vec3 groundMacroLight;
uniform vec4 groundDetail;
uniform vec2 groundDetailMix;
flat varying vec4 vLayers;
varying vec4 vWeights;
varying vec2 vGroundUv;
varying vec3 vRockPos;
varying vec3 vRockNormal;

vec3 rockBlend() {
  vec3 n = pow( abs( normalize( vRockNormal ) ), vec3( groundRockLook.x ) );
  return n / max( n.x + n.y + n.z, 1e-4 );
}

vec2 rockSide( bool alongZ ) {
  return vec2( alongZ ? vRockPos.z : vRockPos.x, -vRockPos.y * groundRockLook.y ) / groundRockLook.z;
}

bool isRock( float layer ) {
  return abs( layer - groundRock ) < 0.5;
}

bool isOrganic( float layer ) {
  return ( ( groundOrganic >> int( layer + 0.5 ) ) & 1 ) == 1;
}

float groundHash( vec2 p ) {
  return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
}

float groundNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  float a = groundHash( i );
  float b = groundHash( i + vec2( 1.0, 0.0 ) );
  float c = groundHash( i + vec2( 0.0, 1.0 ) );
  float d = groundHash( i + vec2( 1.0, 1.0 ) );
  return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y );
}

vec3 groundTint = vec3( 1.0 );
float groundMix = 0.0;

vec2 groundDetailUv() {
  float s = sin( groundDetail.y );
  float c = cos( groundDetail.y );
  return mat2( c, -s, s, c ) * vGroundUv * groundDetail.x + 0.37;
}

vec3 groundAt( float layer ) {
  vec3 w = isRock( layer ) ? rockBlend() : vec3( 0.0, 1.0, 0.0 );
  vec3 base = texture( groundAlbedo, vec3( vGroundUv, layer ) ).rgb;
  if ( isOrganic( layer ) ) base = mix( base, texture( groundAlbedo, vec3( groundDetailUv(), layer ) ).rgb, groundMix ) * groundTint;
  vec3 c = w.y * base;
  if ( w.x > 0.01 ) c += w.x * texture( groundAlbedo, vec3( rockSide( true ), layer ) ).rgb;
  if ( w.z > 0.01 ) c += w.z * texture( groundAlbedo, vec3( rockSide( false ), layer ) ).rgb;
  return c;
}

vec2 groundUvFor( float layer ) {
  vec3 w = isRock( layer ) ? rockBlend() : vec3( 0.0, 1.0, 0.0 );
  vec2 uv = vGroundUv;
  if ( w.x > w.y && w.x >= w.z ) uv = rockSide( true );
  if ( w.z > w.y && w.z > w.x ) uv = rockSide( false );
  return uv;
}
`;

const SAMPLE = `
vec3 gAlbedo;
vec3 gNormal;
float gRough;
vec2 gNormalUv;
float gSand;
{
  float gMacro = groundNoise( vGroundUv * groundMacroScale.x ) * 0.6 + groundNoise( vGroundUv * groundMacroScale.y + 5.3 ) * 0.4;
  groundTint = mix( groundMacroDark, groundMacroLight, smoothstep( 0.2, 0.8, gMacro ) );
  groundMix = smoothstep( groundDetailMix.x, groundDetailMix.y, groundNoise( vGroundUv * groundDetail.z ) );
  vec4 w = vWeights;
  float top = vLayers.x;
  vec3 a0 = groundAt( vLayers.x );
  if ( w.y + w.z + w.w < 0.002 ) {
    gAlbedo = a0;
    gSand = swashable( vLayers.x );
  } else {
    vec3 a1 = groundAt( vLayers.y );
    vec3 a2 = a0;
    vec3 a3 = a0;
    if ( w.z + w.w >= 0.002 ) {
      a2 = groundAt( vLayers.z );
      a3 = groundAt( vLayers.w );
    }
    vec4 lum = vec4( dot( a0, vec3( 0.333 ) ), dot( a1, vec3( 0.333 ) ), dot( a2, vec3( 0.333 ) ), dot( a3, vec3( 0.333 ) ) );
    vec4 h = pow( max( w * ( 0.55 + lum ), vec4( 1e-4 ) ), vec4( groundSharp ) );
    h /= max( h.x + h.y + h.z + h.w, 1e-4 );
    gAlbedo = a0 * h.x + a1 * h.y + a2 * h.z + a3 * h.w;
    gSand = dot( h, vec4( swashable( vLayers.x ), swashable( vLayers.y ), swashable( vLayers.z ), swashable( vLayers.w ) ) );
    float best = h.x;
    if ( h.y > best ) { best = h.y; top = vLayers.y; }
    if ( h.z > best ) { best = h.z; top = vLayers.z; }
    if ( h.w > best ) { top = vLayers.w; }
  }
  gNormalUv = groundUvFor( top );
  gNormal = texture( groundNormal, vec3( gNormalUv, top ) ).xyz;
  gRough = texture( groundOrm, vec3( gNormalUv, top ) ).g;
}
diffuseColor.rgb *= gAlbedo;
`;

export const NORMAL_BEGIN = ShaderChunk.normal_fragment_begin.replace(
  /(getTangentFrame\( - vViewPosition, normal,\s*#if defined\( USE_NORMALMAP \)\s*)vNormalMapUv/,
  '$1gNormalUv',
);

export const organicMask = (): number => GROUND.organic.reduce((mask, layer) => mask | (1 << GROUND_LAYERS.indexOf(layer)), 0);

export function groundMaterial(textures: GroundTextures): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    map: placeholder(),
    normalMap: placeholder(),
    roughnessMap: placeholder(),
    normalScale: new Vector2(GROUND.normalScale, GROUND.normalScale),
    roughness: 1,
    metalness: 0,
  });
  material.name = 'ground';
  material.userData.layers = textures.albedo.image.depth;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.groundAlbedo = { value: textures.albedo };
    shader.uniforms.groundNormal = { value: textures.normal };
    shader.uniforms.groundOrm = { value: textures.orm };
    shader.uniforms.groundSharp = { value: GROUND.blendSharpness };
    shader.uniforms.groundRock = { value: GROUND_LAYERS.indexOf('cliff') };
    const { macro } = GROUND;
    shader.uniforms.groundOrganic = { value: organicMask() };
    shader.uniforms.groundMacroScale = { value: new Vector2(macro.scales[0], macro.scales[1]) };
    shader.uniforms.groundMacroDark = { value: new Vector3(...macro.dark) };
    shader.uniforms.groundMacroLight = { value: new Vector3(...macro.light) };
    shader.uniforms.groundDetail = { value: new Vector4(macro.detail.scale, macro.detail.turn, macro.detail.noise, 0) };
    shader.uniforms.groundDetailMix = { value: new Vector2(macro.detail.from, macro.detail.to) };
    shader.uniforms.groundRockLook = { value: new Vector3(TERRAIN_SHAPE.rock.sharp, TERRAIN_SHAPE.rock.stretch, GROUND.worldScale) };
    Object.assign(shader.uniforms, swashUniforms);
    shader.vertexShader =
      VERTEX_HEAD +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\nvLayers = aLayers;\nvWeights = aWeights;\nvGroundUv = uv / ${GROUND.worldScale.toFixed(3)};\nvRockPos = position;\nvRockNormal = normal;`,
      );
    shader.fragmentShader =
      FRAGMENT_HEAD +
      SWASH_COMMON +
      SWASH_HEAD +
      shader.fragmentShader
        .replace('#include <map_fragment>', SAMPLE)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${SWASH_APPLY}`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * gRough;\n${SWASH_ROUGH}`)
        .replace('#include <normal_fragment_begin>', NORMAL_BEGIN)
        .replace(
          '#include <normal_fragment_maps>',
          'vec3 mapN = gNormal * 2.0 - 1.0;\nmapN.xy *= normalScale;\nnormal = normalize( tbn * mapN );',
        );
  };
  material.customProgramCacheKey = () => 'ground';
  return material;
}
