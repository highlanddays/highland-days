import { Color, DataTexture, MeshStandardMaterial, NoColorSpace, SRGBColorSpace, Vector2, Vector4, type Texture } from 'three';
import { WATER } from '../config/world';
import { surfaceSet } from './surfaces';

const clock = { value: 0 };
const sky = { value: new Color(WATER.glow.fallback) };

export const setWaterSky = (hex: number): void => {
  sky.value.setHex(hex);
};

export const setWaterTime = (time: number): void => {
  clock.value = time;
};

export const waterTime = (): number => clock.value;

const pixel = (rgba: [number, number, number, number], srgb: boolean): Texture => {
  const t = new DataTexture(new Uint8Array(rgba), 1, 1);
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.needsUpdate = true;
  return t;
};

const VERTEX_HEAD = `
attribute vec2 aFlow;
varying vec2 vFlow;
varying vec2 vWaterUv;
`;

const FRAGMENT_HEAD = `
uniform float waterTime;
uniform vec4 waterLook;
uniform vec3 waterFoam;
uniform float waterDrift;
uniform float waterCalm;
uniform vec3 waterSky;
uniform vec4 waterGlow;
uniform float waterFacing;
varying vec2 vFlow;
varying vec2 vWaterUv;
`;

const SAMPLE = `
vec3 wNormal;
float wFoam = 0.0;
{
  vec2 wUv = vWaterUv * waterLook.y;
  float wSpeed = length( vFlow );
  if ( wSpeed > 0.001 ) {
    float c = waterLook.x;
    float p0 = fract( waterTime / c );
    float p1 = fract( waterTime / c + 0.5 );
    float k = abs( 1.0 - 2.0 * p0 );
    vec2 d = vFlow * c * waterLook.y;
    vec2 u0 = wUv - d * p0;
    vec2 u1 = wUv - d * p1 + vec2( 0.37, 0.61 );
    wNormal = mix( texture2D( normalMap, u0 ).xyz, texture2D( normalMap, u1 ).xyz, k );
    vec2 dir = vFlow / wSpeed;
    vec2 side = vec2( -dir.y, dir.x );
    vec2 stretch = waterGlow.zw;
    vec2 f0 = vec2( dot( u0, side ) * stretch.x, dot( u0, dir ) * stretch.y );
    vec2 f1 = vec2( dot( u1, side ) * stretch.x, dot( u1, dir ) * stretch.y );
    float f = mix( texture2D( map, f0 ).r, texture2D( map, f1 ).r, k );
    wFoam = f * waterLook.z * clamp( wSpeed / waterLook.w, 0.0, 1.0 );
  } else {
    vec2 drift = vec2( 1.0, 0.6 ) * waterTime * waterDrift;
    vec3 a = texture2D( normalMap, wUv + drift ).xyz * 2.0 - 1.0;
    vec3 b = texture2D( normalMap, wUv * 0.73 - drift.yx * 1.3 + 0.5 ).xyz * 2.0 - 1.0;
    wNormal = normalize( vec3( ( a.xy + b.xy ) * waterCalm, a.z * b.z ) ) * 0.5 + 0.5;
  }
}
diffuseColor.rgb = mix( diffuseColor.rgb, waterFoam, wFoam );
diffuseColor.a = mix( diffuseColor.a, 1.0, wFoam * 0.6 );
`;

const GLOW = `
#include <emissivemap_fragment>
{
  vec2 slope = wNormal.xy * 2.0 - 1.0;
  float crest = smoothstep( waterGlow.x, waterGlow.x + 0.35, length( slope ) );
  float facing = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
  totalEmissiveRadiance += waterSky * ( crest * waterGlow.y + facing * facing * waterFacing ) * ( 1.0 - wFoam );
}
`;

export function waterMaterial(): MeshStandardMaterial {
  const set = surfaceSet('water');
  const material = new MeshStandardMaterial({
    color: WATER.color,
    map: set?.map ?? pixel([0, 0, 0, 255], true),
    normalMap: set?.normalMap ?? pixel([128, 128, 255, 255], false),
    normalScale: new Vector2(WATER.normalScale, WATER.normalScale),
    roughness: WATER.roughness,
    metalness: 0,
    transparent: true,
    opacity: WATER.opacity,
    depthWrite: false,
  });
  material.name = 'water';
  const look = new Vector4(WATER.flow.cycle, 1 / WATER.textureTiles, WATER.foam.amount, WATER.flow.speed);
  const glow = new Vector4(WATER.glow.crest, WATER.glow.strength, WATER.foam.stretch[0], WATER.foam.stretch[1]);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waterTime = clock;
    shader.uniforms.waterLook = { value: look };
    shader.uniforms.waterFoam = { value: new Color(WATER.foam.color) };
    shader.uniforms.waterDrift = { value: WATER.still.drift };
    shader.uniforms.waterCalm = { value: WATER.still.calm };
    shader.uniforms.waterSky = sky;
    shader.uniforms.waterGlow = { value: glow };
    shader.uniforms.waterFacing = { value: WATER.glow.facing };
    shader.vertexShader =
      VERTEX_HEAD +
      shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvFlow = vec2( aFlow.x, -aFlow.y );\nvWaterUv = uv;');
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        .replace('#include <map_fragment>', SAMPLE)
        .replace('#include <emissivemap_fragment>', GLOW)
        .replace(
          '#include <normal_fragment_maps>',
          'vec3 mapN = wNormal * 2.0 - 1.0;\nmapN.xy *= normalScale;\nnormal = normalize( tbn * mapN );',
        );
  };
  material.customProgramCacheKey = () => 'water';
  return material;
}
