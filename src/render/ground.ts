import {
  DataArrayTexture,
  DataTexture,
  LinearMipmapLinearFilter,
  LinearFilter,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
  type ColorSpace,
} from 'three';
import { GROUND, GROUND_LAYERS } from '../config/ground';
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
`;

const FRAGMENT_HEAD = `
precision highp sampler2DArray;
uniform sampler2DArray groundAlbedo;
uniform sampler2DArray groundNormal;
uniform sampler2DArray groundRough;
uniform float groundSharp;
flat varying vec4 vLayers;
varying vec4 vWeights;
varying vec2 vGroundUv;
`;

const SAMPLE = `
vec3 gAlbedo;
vec3 gNormal;
float gRough;
{
  vec4 w = vWeights;
  vec3 a0 = texture( groundAlbedo, vec3( vGroundUv, vLayers.x ) ).rgb;
  if ( w.y + w.z + w.w < 0.002 ) {
    gAlbedo = a0;
    gNormal = texture( groundNormal, vec3( vGroundUv, vLayers.x ) ).xyz;
    gRough = texture( groundRough, vec3( vGroundUv, vLayers.x ) ).r;
  } else {
    vec3 a1 = texture( groundAlbedo, vec3( vGroundUv, vLayers.y ) ).rgb;
    vec3 a2 = texture( groundAlbedo, vec3( vGroundUv, vLayers.z ) ).rgb;
    vec3 a3 = texture( groundAlbedo, vec3( vGroundUv, vLayers.w ) ).rgb;
    vec4 lum = vec4( dot( a0, vec3( 0.333 ) ), dot( a1, vec3( 0.333 ) ), dot( a2, vec3( 0.333 ) ), dot( a3, vec3( 0.333 ) ) );
    vec4 h = pow( max( w * ( 0.55 + lum ), vec4( 1e-4 ) ), vec4( groundSharp ) );
    h /= max( h.x + h.y + h.z + h.w, 1e-4 );
    gAlbedo = a0 * h.x + a1 * h.y + a2 * h.z + a3 * h.w;
    gNormal = texture( groundNormal, vec3( vGroundUv, vLayers.x ) ).xyz * h.x
      + texture( groundNormal, vec3( vGroundUv, vLayers.y ) ).xyz * h.y
      + texture( groundNormal, vec3( vGroundUv, vLayers.z ) ).xyz * h.z
      + texture( groundNormal, vec3( vGroundUv, vLayers.w ) ).xyz * h.w;
    gRough = texture( groundRough, vec3( vGroundUv, vLayers.x ) ).r * h.x
      + texture( groundRough, vec3( vGroundUv, vLayers.y ) ).r * h.y
      + texture( groundRough, vec3( vGroundUv, vLayers.z ) ).r * h.z
      + texture( groundRough, vec3( vGroundUv, vLayers.w ) ).r * h.w;
  }
}
diffuseColor.rgb *= gAlbedo;
`;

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
    shader.vertexShader =
      VERTEX_HEAD +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\nvLayers = aLayers;\nvWeights = aWeights;\nvGroundUv = uv / ${GROUND.worldScale.toFixed(3)};`,
      );
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        .replace('#include <map_fragment>', SAMPLE)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * gRough;')
        .replace(
          '#include <normal_fragment_maps>',
          'vec3 mapN = gNormal * 2.0 - 1.0;\nmapN.xy *= normalScale;\nnormal = normalize( tbn * mapN );',
        );
  };
  material.customProgramCacheKey = () => 'ground';
  return material;
}
