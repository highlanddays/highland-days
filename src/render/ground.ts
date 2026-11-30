import {
  DataArrayTexture,
  DataTexture,
  LinearMipmapLinearFilter,
  LinearFilter,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  ShaderChunk,
  Vector2,
  Vector3,
  type ColorSpace,
} from 'three';
import { GROUND, GROUND_LAYERS } from '../config/ground';
import { TERRAIN_SHAPE } from '../config/world';
import { assetUrl } from '../core/assetUrl';

export interface GroundTextures {
  albedo: DataArrayTexture;
  normal: DataArrayTexture;
  rough: DataArrayTexture;
}

async function loadArray(path: string, colorSpace: ColorSpace): Promise<DataArrayTexture> {
  const response = await fetch(assetUrl(path));
  if (!response.ok) throw new Error(`Tekstur ${path} gagal dimuat (HTTP ${String(response.status)})`);
  const bitmap = await createImageBitmap(await response.blob());
  const size = bitmap.width;
  const tall = bitmap.height;
  const layers = Math.round(tall / size);
  const canvas = new OffscreenCanvas(size, tall);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('canvas 2d tidak tersedia');
  g.drawImage(bitmap, 0, 0);
  bitmap.close();
  const data = new Uint8Array(g.getImageData(0, 0, size, tall).data.buffer);
  const texture = new DataArrayTexture(data, size, size, layers);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.colorSpace = colorSpace;
  texture.needsUpdate = true;
  return texture;
}

let loading: Promise<GroundTextures> | null = null;

export function groundTextures(): Promise<GroundTextures> {
  loading ??= Promise.all([
    loadArray(GROUND.files.albedo, SRGBColorSpace),
    loadArray(GROUND.files.normal, NoColorSpace),
    loadArray(GROUND.files.rough, NoColorSpace),
  ]).then(([albedo, normal, rough]) => {
    if (albedo.image.depth !== GROUND_LAYERS.length) throw new Error('Jumlah lapisan tekstur tanah tidak cocok');
    return { albedo, normal, rough };
  });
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
uniform sampler2DArray groundRough;
uniform float groundSharp;
uniform float groundRock;
uniform vec3 groundRockLook;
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

vec3 groundAt( float layer ) {
  vec3 w = isRock( layer ) ? rockBlend() : vec3( 0.0, 1.0, 0.0 );
  vec3 c = w.y * texture( groundAlbedo, vec3( vGroundUv, layer ) ).rgb;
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
{
  vec4 w = vWeights;
  float top = vLayers.x;
  vec3 a0 = groundAt( vLayers.x );
  if ( w.y + w.z + w.w < 0.002 ) {
    gAlbedo = a0;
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
    float best = h.x;
    if ( h.y > best ) { best = h.y; top = vLayers.y; }
    if ( h.z > best ) { best = h.z; top = vLayers.z; }
    if ( h.w > best ) { top = vLayers.w; }
  }
  gNormalUv = groundUvFor( top );
  gNormal = texture( groundNormal, vec3( gNormalUv, top ) ).xyz;
  gRough = texture( groundRough, vec3( gNormalUv, top ) ).r;
}
diffuseColor.rgb *= gAlbedo;
`;

export const NORMAL_BEGIN = ShaderChunk.normal_fragment_begin.replace(
  /(getTangentFrame\( - vViewPosition, normal,\s*#if defined\( USE_NORMALMAP \)\s*)vNormalMapUv/,
  '$1gNormalUv',
);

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
    shader.uniforms.groundRough = { value: textures.rough };
    shader.uniforms.groundSharp = { value: GROUND.blendSharpness };
    shader.uniforms.groundRock = { value: GROUND_LAYERS.indexOf('cliff') };
    shader.uniforms.groundRockLook = { value: new Vector3(TERRAIN_SHAPE.rock.sharp, TERRAIN_SHAPE.rock.stretch, GROUND.worldScale) };
    shader.vertexShader =
      VERTEX_HEAD +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\nvLayers = aLayers;\nvWeights = aWeights;\nvGroundUv = uv / ${GROUND.worldScale.toFixed(3)};\nvRockPos = position;\nvRockNormal = normal;`,
      );
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        .replace('#include <map_fragment>', SAMPLE)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * gRough;')
        .replace('#include <normal_fragment_begin>', NORMAL_BEGIN)
        .replace(
          '#include <normal_fragment_maps>',
          'vec3 mapN = gNormal * 2.0 - 1.0;\nmapN.xy *= normalScale;\nnormal = normalize( tbn * mapN );',
        );
  };
  material.customProgramCacheKey = () => 'ground';
  return material;
}
