import {
  Color,
  DataTexture,
  Matrix4,
  type Camera,
  MeshStandardMaterial,
  NoColorSpace,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
  type Texture,
} from 'three';
import { SPRING, WATER, WATER_FX, type SpringType } from '../config/world';
import { surfaceSet } from './surfaces';
import { SURF_FRAGMENT, SURF_HEAD, SURF_VERTEX, SWASH_COMMON, swashUniforms } from './swash';

const clock = { value: 0 };
const view = {
  scene: { value: null as Texture | null },
  depth: { value: null as Texture | null },
  mode: { value: 0 },
  pixel: { value: new Vector2(1, 1) },
  range: { value: new Vector2(0.1, 100) },
  projection: { value: new Matrix4() },
  refract: { value: new Vector4(WATER.view.refract, WATER.view.ssr.steps, WATER.view.ssr.step, WATER.view.ssr.thickness) },
  mirror: { value: new Vector2(WATER.view.ssr.strength, WATER.view.ssr.edge) },
};

export const WATER_VIEW_MODES = { sky: 0, refract: 1, mirror: 2 } as const;
export type WaterViewMode = keyof typeof WATER_VIEW_MODES;

export interface WaterView {
  mode: WaterViewMode;
  scene: Texture | null;
  depth: Texture | null;
  width: number;
  height: number;
  near: number;
  far: number;
  projection: Matrix4 | null;
}

export const setWaterView = (next: WaterView): void => {
  view.mode.value = next.scene && next.depth ? WATER_VIEW_MODES[next.mode] : 0;
  view.scene.value = next.scene;
  view.depth.value = next.depth;
  view.pixel.value.set(1 / Math.max(1, next.width), 1 / Math.max(1, next.height));
  view.range.value.set(next.near, next.far);
  if (next.projection) view.projection.value.copy(next.projection);
};

export const waterViewMode = (): number => view.mode.value;

const RIPPLE_SLOTS = WATER_FX.ripples.max;
const ripples = { value: Array.from({ length: RIPPLE_SLOTS }, () => new Vector4()) };

export const setWaterRipples = (list: readonly { x: number; z: number; age: number }[]): void => {
  const recent = list.slice(-RIPPLE_SLOTS);
  ripples.value.forEach((slot, i) => {
    const r = recent[i];
    if (r) slot.set(r.x, r.z, r.age, Math.max(0, 1 - r.age / WATER_FX.ripples.life));
    else slot.set(0, 0, 0, 0);
  });
};

export const waterRipples = (): number => ripples.value.filter((r) => r.w > 0).length;

const SPRING_SLOTS = SPRING.max;
const springs = {
  at: { value: Array.from({ length: SPRING_SLOTS }, () => new Vector4()) },
  shallow: { value: Array.from({ length: SPRING_SLOTS }, () => new Color()) },
  deep: { value: Array.from({ length: SPRING_SLOTS }, () => new Color()) },
};

export const setWaterSprings = (list: readonly { x: number; z: number; radius: number; type: SpringType }[]): void => {
  springs.at.value.forEach((slot, i) => {
    const s = list[i];
    if (!s) {
      slot.set(0, 0, 0, 0);
      return;
    }
    const look = SPRING.water[s.type];
    slot.set(s.x, s.z, s.radius + SPRING.reach, look.milk);
    springs.shallow.value[i]?.set(look.shallow);
    springs.deep.value[i]?.set(look.deep);
  });
};

export const waterSprings = (): number => springs.at.value.filter((s) => s.z > 0).length;

export const withWaterLayer = <T extends Camera>(camera: T): T => {
  camera.layers.enable(WATER.view.layer);
  return camera;
};
const sky = { value: new Color(WATER.glow.fallback) };
export const waterSkyUniform = sky;

export const setWaterSky = (color: Color): void => {
  sky.value.copy(color);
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
attribute float aDepth;
attribute float aSea;
varying float vSea;
varying vec2 vFlow;
varying vec2 vWaterUv;
varying float vDepth;
varying vec2 vWaterXz;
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
uniform vec3 waterShallow;
uniform vec3 waterDeep;
uniform vec4 waterTone;
uniform vec4 waterShore;
uniform vec2 waterAbyss;
uniform float waterFlowBlend;
uniform vec4 waterSparkle;
uniform vec2 waterFresnel;
uniform vec3 waterReflect;
uniform vec2 waterFoamCut;
uniform sampler2D waterScene;
uniform sampler2D waterSceneDepth;
uniform float waterMode;
uniform vec2 waterPixel;
uniform vec2 waterRange;
uniform vec4 waterRefract;
uniform vec2 waterMirror;
uniform mat4 waterProjection;
uniform vec4 waterRipples[ ${RIPPLE_SLOTS} ];
uniform vec4 waterRippleShape;
uniform vec4 waterSprings[ ${SPRING_SLOTS} ];
uniform vec3 waterSpringShallow[ ${SPRING_SLOTS} ];
uniform vec3 waterSpringDeep[ ${SPRING_SLOTS} ];
varying vec2 vWaterXz;
varying vec2 vFlow;
varying vec2 vWaterUv;
varying float vDepth;
varying float vSea;
`;

const SAMPLE = `
vec3 wNormal;
float wFoam = 0.0;
{
  vec2 wUv = vWaterUv * waterLook.y;
  float wSpeed = length( vFlow );
  vec2 drift = vec2( 1.0, 0.6 ) * waterTime * waterDrift;
  vec3 ca = texture2D( normalMap, wUv + drift ).xyz * 2.0 - 1.0;
  vec3 cb = texture2D( normalMap, wUv * 0.73 - drift.yx * 1.3 + 0.5 ).xyz * 2.0 - 1.0;
  wNormal = normalize( vec3( ( ca.xy + cb.xy ) * waterCalm, ca.z * cb.z ) ) * 0.5 + 0.5;
  if ( wSpeed > 0.001 ) {
    float c = waterLook.x;
    float p0 = fract( waterTime / c );
    float p1 = fract( waterTime / c + 0.5 );
    float k = abs( 1.0 - 2.0 * p0 );
    vec2 d = vFlow * c * waterLook.y;
    vec2 u0 = wUv - d * p0;
    vec2 u1 = wUv - d * p1 + vec2( 0.37, 0.61 );
    vec3 flowing = mix( texture2D( normalMap, u0 ).xyz, texture2D( normalMap, u1 ).xyz, k );
    wNormal = mix( wNormal, flowing, smoothstep( 0.0, waterFlowBlend, wSpeed ) );
    vec2 dir = vFlow / wSpeed;
    vec2 side = vec2( -dir.y, dir.x );
    vec2 stretch = waterGlow.zw;
    vec2 f0 = vec2( dot( u0, side ) * stretch.x, dot( u0, dir ) * stretch.y );
    vec2 f1 = vec2( dot( u1, side ) * stretch.x, dot( u1, dir ) * stretch.y );
    float f = mix( texture2D( map, f0 ).r, texture2D( map, f1 ).r, k );
    wFoam = smoothstep( waterFoamCut.x, waterFoamCut.y, f ) * waterLook.z * clamp( wSpeed / waterLook.w, 0.0, 1.0 );
  }
}
{
  vec2 bump = vec2( 0.0 );
  for ( int i = 0; i < ${RIPPLE_SLOTS}; i++ ) {
    vec4 r = waterRipples[ i ];
    if ( r.w <= 0.0 ) continue;
    vec2 d = vWaterXz - r.xy;
    float dist = length( d );
    float band = ( dist - r.z * waterRippleShape.x ) / waterRippleShape.y;
    float envelope = exp( -band * band ) * r.w;
    bump += d / max( dist, 0.001 ) * cos( band * waterRippleShape.z ) * envelope;
  }
  wNormal = normalize( wNormal * 2.0 - 1.0 + vec3( bump * waterRippleShape.w, 0.0 ) ) * 0.5 + 0.5;
}
float wDeep = smoothstep( 0.0, waterTone.x, vDepth );
diffuseColor.rgb = mix( waterShallow, waterDeep, wDeep );
diffuseColor.a *= mix( waterTone.y, 1.0, wDeep );
diffuseColor.a = mix( diffuseColor.a, 1.0, smoothstep( waterAbyss.x, waterAbyss.y, vDepth ) );
for ( int i = 0; i < ${SPRING_SLOTS}; i++ ) {
  vec4 s = waterSprings[ i ];
  if ( s.z <= 0.0 ) continue;
  float k = 1.0 - smoothstep( s.z - ${SPRING.edge.toFixed(2)}, s.z + ${SPRING.edge.toFixed(2)}, distance( vWaterXz, s.xy ) );
  if ( k <= 0.0 ) continue;
  diffuseColor.rgb = mix( diffuseColor.rgb, mix( waterSpringShallow[ i ], waterSpringDeep[ i ], wDeep ), k );
  diffuseColor.a = mix( diffuseColor.a, mix( s.w * 0.6, s.w, wDeep ), k );
}
{
  float edge = 1.0 - smoothstep( 0.0, waterShore.x, vDepth );
  float grain = texture2D( map, vWaterUv * 0.35 + vec2( waterTime * 0.02, waterTime * 0.013 ) ).r;
  float wave = 0.5 + 0.5 * sin( vDepth / waterShore.x * waterShore.y - waterTime * waterShore.z * 6.2832 );
  float band = 1.0 - smoothstep( 0.0, waterShore.x * 2.4, vDepth );
  float lip = smoothstep( 0.45, 0.75, edge + ( grain - 0.5 ) * waterTone.z );
  float ring = smoothstep( 0.7, 0.9, wave + ( grain - 0.5 ) * waterTone.z ) * band * 0.7;
  wFoam = max( wFoam, max( lip, ring ) * waterTone.w );
}
${SURF_FRAGMENT}
diffuseColor.rgb = mix( diffuseColor.rgb, waterFoam, wFoam );
diffuseColor.a = mix( diffuseColor.a, 1.0, wFoam * 0.8 );
`;

const GLOW = `
#include <emissivemap_fragment>
vec3 wReflSky = vec3( 0.0 );
float wReflK = 0.0;
{
  vec2 slope = wNormal.xy * 2.0 - 1.0;
  float crest = smoothstep( waterGlow.x, waterGlow.x + 0.35, length( slope ) );
  float facing = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
  float fresnel = waterFresnel.x + ( 1.0 - waterFresnel.x ) * pow( facing, 5.0 );
  diffuseColor.a = mix( diffuseColor.a, 1.0, clamp( fresnel * waterFresnel.y, 0.0, 1.0 ) );
  totalEmissiveRadiance += waterSky * ( crest * waterGlow.y + facing * facing * waterFacing ) * ( 1.0 - wFoam );
  vec3 wSky = waterSky;
  #ifdef USE_ENVMAP
  wSky = getIBLRadiance( normalize( vViewPosition ), normal, waterReflect.y );
  #endif
  float wMirror = mix( waterReflect.x, 1.0, fresnel ) * waterReflect.z;
  wReflK = wMirror * ( 1.0 - wFoam );
  wReflSky = wSky * wReflK;
  totalEmissiveRadiance += wReflSky / max( diffuseColor.a, 0.05 );
  vec2 sCell = vWaterUv * waterSparkle.x;
  vec2 sId = floor( sCell );
  float sHash = fract( sin( dot( sId, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  float sOn = step( 1.0 - waterSparkle.y, sHash );
  float sBlink = pow( max( 0.0, sin( waterTime * waterSparkle.z + sHash * 62.83 ) ), 12.0 );
  float sDot = 1.0 - smoothstep( 0.03, 0.1, length( fract( sCell ) - 0.5 ) );
  float sDay = clamp( dot( waterSky, vec3( 0.333 ) ) * 1.4, 0.0, 1.0 );
  totalEmissiveRadiance += vec3( sOn * sBlink * sDot * mix( 0.35, 1.0, crest ) * waterSparkle.w * sDay * ( 1.0 - wFoam ) );
}
`;

const VIEW = `
if ( waterMode > 0.5 ) {
  vec2 sUv = gl_FragCoord.xy * waterPixel;
  if ( texture2D( waterSceneDepth, sUv ).x < gl_FragCoord.z - 0.00002 ) discard;
  vec2 bend = ( wNormal.xy * 2.0 - 1.0 ) * waterRefract.x * clamp( vDepth / waterTone.x, 0.25, 1.0 );
  vec2 rUv = clamp( sUv + bend, vec2( 0.0 ), vec2( 1.0 ) );
  if ( texture2D( waterSceneDepth, rUv ).x < gl_FragCoord.z ) rUv = sUv;
  vec3 below = texture2D( waterScene, rUv ).rgb;
  outgoingLight = mix( below, outgoingLight, diffuseColor.a );
  if ( waterMode > 1.5 ) {
    vec3 origin = -vViewPosition;
    vec3 ray = reflect( normalize( origin ), normal );
    float hit = 0.0;
    vec2 hitUv = sUv;
    for ( int i = 1; i <= 32; i++ ) {
      if ( float( i ) > waterRefract.y ) break;
      vec3 p = origin + ray * waterRefract.z * float( i ) * ( 1.0 + float( i ) * 0.15 );
      vec4 clip = waterProjection * vec4( p, 1.0 );
      vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
      if ( uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 ) break;
      float sceneZ = waterRange.x * waterRange.y / ( ( waterRange.y - waterRange.x ) * texture2D( waterSceneDepth, uv ).x - waterRange.y );
      float gap = sceneZ - p.z;
      if ( gap > 0.0 && gap < waterRefract.w ) {
        vec2 fade = smoothstep( vec2( 0.0 ), vec2( waterMirror.y ), uv ) * smoothstep( vec2( 0.0 ), vec2( waterMirror.y ), 1.0 - uv );
        hit = fade.x * fade.y * ( 1.0 - float( i ) / ( waterRefract.y + 1.0 ) );
        hitUv = uv;
        break;
      }
    }
    vec3 seen = texture2D( waterScene, hitUv ).rgb;
    outgoingLight += ( seen * wReflK - wReflSky ) * hit * waterMirror.x;
  }
  diffuseColor.a = 1.0;
}
#include <opaque_fragment>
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
  const { look: L } = WATER;
  const tone = new Vector4(L.range, L.clear, L.shore.noise, L.shore.amount);
  const shore = new Vector4(L.shore.width, L.shore.bands, L.shore.speed, 0);
  const sparkle = new Vector4(L.sparkle.cells, L.sparkle.rate, L.sparkle.speed, L.sparkle.strength);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waterTime = clock;
    shader.uniforms.waterLook = { value: look };
    shader.uniforms.waterFoam = { value: new Color(WATER.foam.color) };
    shader.uniforms.waterDrift = { value: WATER.still.drift };
    shader.uniforms.waterCalm = { value: WATER.still.calm };
    shader.uniforms.waterSky = sky;
    shader.uniforms.waterGlow = { value: glow };
    shader.uniforms.waterFacing = { value: WATER.glow.facing };
    shader.uniforms.waterShallow = { value: new Color(WATER.look.shallow) };
    shader.uniforms.waterDeep = { value: new Color(WATER.look.deep) };
    shader.uniforms.waterTone = { value: tone };
    shader.uniforms.waterShore = { value: shore };
    Object.assign(shader.uniforms, swashUniforms);
    shader.uniforms.waterFlowBlend = { value: WATER.flow.blend };
    shader.uniforms.waterAbyss = { value: new Vector2(L.sea.abyss[0], L.sea.abyss[1]) };
    shader.uniforms.waterSparkle = { value: sparkle };
    shader.uniforms.waterFresnel = { value: new Vector2(L.fresnel.base, L.fresnel.strength) };
    shader.uniforms.waterFoamCut = { value: new Vector2(WATER.foam.cut[0], WATER.foam.cut[1]) };
    shader.uniforms.waterScene = view.scene;
    shader.uniforms.waterSceneDepth = view.depth;
    shader.uniforms.waterMode = view.mode;
    shader.uniforms.waterPixel = view.pixel;
    shader.uniforms.waterRange = view.range;
    shader.uniforms.waterRefract = view.refract;
    shader.uniforms.waterMirror = view.mirror;
    shader.uniforms.waterProjection = view.projection;
    shader.uniforms.waterRipples = ripples;
    shader.uniforms.waterRippleShape = {
      value: new Vector4(WATER_FX.ripples.speed, WATER_FX.ripples.width, WATER_FX.ripples.waves, WATER_FX.ripples.strength),
    };
    shader.uniforms.waterSprings = springs.at;
    shader.uniforms.waterSpringShallow = springs.shallow;
    shader.uniforms.waterSpringDeep = springs.deep;
    shader.uniforms.waterReflect = { value: new Vector3(L.reflect.min, L.reflect.roughness, L.reflect.strength) };
    shader.vertexShader =
      VERTEX_HEAD +
      SWASH_COMMON +
      SURF_HEAD +
      shader.vertexShader
        .replace('#include <begin_vertex>', SURF_VERTEX)
        .replace(
          '#include <uv_vertex>',
          '#include <uv_vertex>\nvFlow = vec2( aFlow.x, -aFlow.y );\nvWaterUv = uv;\nvDepth = aDepth;\nvSea = aSea;\nvWaterXz = ( modelMatrix * vec4( position, 1.0 ) ).xz;',
        );
    shader.fragmentShader =
      FRAGMENT_HEAD +
      SWASH_COMMON +
      SURF_HEAD +
      shader.fragmentShader
        .replace('#include <map_fragment>', SAMPLE)
        .replace('#include <emissivemap_fragment>', GLOW)
        .replace('#include <opaque_fragment>', VIEW)
        .replace(
          '#include <normal_fragment_maps>',
          'vec3 mapN = wNormal * 2.0 - 1.0;\nmapN.xy *= normalScale;\nnormal = normalize( tbn * mapN );',
        );
  };
  material.customProgramCacheKey = () => 'water';
  return material;
}
