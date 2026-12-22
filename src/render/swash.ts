import { Color, DataTexture, LinearFilter, RedFormat, UnsignedByteType, Vector2, Vector3, Vector4 } from 'three';
import { SURF, SWASH } from '../config/world';
import { GROUND_LAYERS } from '../config/ground';
import { swashClock, type ShoreField } from '../world/water/swash';

const empty = (): DataTexture => {
  const t = new DataTexture(new Uint8Array([255]), 1, 1, RedFormat, UnsignedByteType);
  t.needsUpdate = true;
  return t;
};

const film = new Color(SWASH.film.color);
const tint = new Color(SURF.tint.color);

export const swashUniforms = {
  swashField: { value: empty() },
  swashOn: { value: 0 },
  swashTime: { value: 0 },
  swashBox: { value: new Vector4(0, 0, 1, 0) },
  swashSize: { value: new Vector2(1, 1) },
  swashRange: { value: new Vector2(SWASH.field.max, SWASH.field.deep) },
  swashWave: { value: new Vector4(SWASH.period, SWASH.jitter, SWASH.rise, SWASH.lag) },
  swashReach: { value: new Vector4(SWASH.reach[0], SWASH.reach[1], SWASH.big.chance, SWASH.big.boost) },
  swashShape: { value: new Vector4(SWASH.spread, SWASH.wobble, SWASH.edge, SWASH.wet.dry) },
  swashFoam: { value: new Vector4(SWASH.foam.width, SWASH.foam.amount, SWASH.foam.trail, SWASH.foam.grow) },
  swashFilm: { value: new Vector4(film.r, film.g, film.b, SWASH.film.opacity) },
  swashLook: { value: new Vector3(SWASH.wet.dark, SWASH.wet.gloss, SWASH.film.gloss) },
  swashLayers: { value: new Vector2(GROUND_LAYERS.indexOf('sand'), GROUND_LAYERS.indexOf('water')) },
  surfA: { value: new Vector4(SURF.speed, SURF.range, SURF.breakAt, SURF.height.bore) },
  surfB: { value: new Vector4(SURF.height.far, SURF.height.peak, SURF.shape.front, SURF.shape.back) },
  surfC: { value: new Vector4(SURF.foam.trail, SURF.foam.linger, SURF.foam.amount, SURF.foam.spread) },
  surfTint: { value: new Vector4(tint.r, tint.g, tint.b, SURF.tint.amount) },
  surfLook: { value: new Vector4(SURF.shape.tilt, SURF.shape.face, SURF.shape.body, SURF.settle) },
};

let current: ShoreField | null = null;

export function setSwashField(field: ShoreField | null): void {
  current = field;
  swashUniforms.swashField.value.dispose();
  if (!field) {
    swashUniforms.swashField.value = empty();
    swashUniforms.swashOn.value = 0;
    return;
  }
  const t = new DataTexture(field.data, field.cols, field.rows, RedFormat, UnsignedByteType);
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.needsUpdate = true;
  swashUniforms.swashField.value = t;
  swashUniforms.swashBox.value.set(field.x0, field.z0, field.cell, 0);
  swashUniforms.swashSize.value.set(field.cols, field.rows);
  swashUniforms.swashRange.value.set(field.max, field.deep);
  swashUniforms.swashOn.value = 1;
}

export const swashField = (): ShoreField | null => current;

export const setSwashTime = (nowMs: number): void => {
  swashUniforms.swashTime.value = swashClock(nowMs);
};

export const swashTime = (): number => swashUniforms.swashTime.value;

export const SWASH_COMMON = `
uniform sampler2D swashField;
uniform float swashOn;
uniform float swashTime;
uniform vec4 swashBox;
uniform vec2 swashSize;
uniform vec2 swashRange;
uniform vec4 swashWave;
uniform vec4 swashReach;
uniform vec4 swashShape;

float swashHash( float n ) {
  float p = fract( n * 0.1031 );
  p *= p + 33.33;
  p *= p + p;
  return fract( p );
}

float swashHash2( vec2 q ) {
  vec3 p = fract( vec3( q.xyx ) * 0.1031 );
  p += dot( p, p.yzx + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}

float swashNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  float a = swashHash2( i );
  float b = swashHash2( i + vec2( 1.0, 0.0 ) );
  float c = swashHash2( i + vec2( 0.0, 1.0 ) );
  float d = swashHash2( i + vec2( 1.0, 1.0 ) );
  return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y );
}

vec4 swashWaveOf( float k, float along ) {
  float start = k * swashWave.x + swashHash( k ) * swashWave.y * swashWave.x;
  float len = swashWave.x * ( 1.0 - swashWave.y * 0.5 ) * mix( 0.85, 1.1, swashHash( k + 7.31 ) );
  float big = swashHash( k * 1.7 + 5.2 ) > 1.0 - swashReach.z ? swashReach.w : 1.0;
  float reach = mix( swashReach.x, swashReach.y, swashHash( k + 17.3 ) * 0.65 + along * 0.35 ) * big;
  return vec4( start, len, reach, start + len * swashWave.z );
}

float swashSigned( vec2 p ) {
  vec2 uv = ( ( p - swashBox.xy ) / swashBox.z + 0.5 ) / swashSize;
  if ( swashOn < 0.5 || any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) return swashRange.x;
  return texture2D( swashField, uv ).r * ( swashRange.x + swashRange.y ) - swashRange.y;
}

float swashBubbles( vec2 p, float n ) {
  vec2 q = mat2( 0.8, -0.6, 0.6, 0.8 ) * p + vec2( n * 1.7, n * 0.9 );
  float b = swashNoise( q * 3.7 ) * 0.55 + swashNoise( mat2( 0.6, 0.8, -0.8, 0.6 ) * q * 9.3 + 7.1 ) * 0.45;
  return smoothstep( 0.22, 0.62, b + 0.08 );
}
`;

export const SWASH_HEAD = `
uniform vec4 swashFoam;
uniform vec4 swashFilm;
uniform vec3 swashLook;
uniform vec2 swashLayers;

float swashable( float layer ) {
  return abs( layer - swashLayers.x ) < 0.5 || abs( layer - swashLayers.y ) < 0.5 ? 1.0 : 0.0;
}

vec4 swashShore( vec2 p ) {
  float d = swashSigned( p );
  if ( d >= swashRange.x * 0.98 ) return vec4( 0.0 );
  if ( d < -0.3 ) return vec4( 1.0, 0.0, 0.0, d );
  d = max( d, 0.0 );
  float along = swashNoise( p / swashShape.x );
  float t = swashTime - along * swashWave.w;
  float n = floor( t / swashWave.x );
  float level = 0.0;
  float foam = 0.0;
  float wet = 0.0;
  float lead = n;
  for ( int i = 0; i < 3; i++ ) {
    float k = n - float( i );
    vec4 w = swashWaveOf( k, along );
    float u = ( t - w.x ) / w.y;
    float rise = swashWave.z;
    float profile = u < 0.0 || u > 1.0 ? 0.0 : u < rise ? 1.0 - ( 1.0 - u / rise ) * ( 1.0 - u / rise ) : 1.0 - smoothstep( rise, 1.0, u );
    float reach = max( 0.0, w.z + ( swashNoise( p / 1.3 + vec2( k * 3.1, 0.0 ) ) - 0.5 ) * swashShape.y );
    float here = reach * profile;
    if ( profile > 0.0 && here > level ) {
      level = here;
      lead = k;
      float front = exp( -pow( ( d - here ) / swashFoam.x, 2.0 ) );
      foam = front * swashFoam.y * smoothstep( 0.0, swashFoam.w, here ) * ( u < rise ? 1.0 : 1.0 - smoothstep( rise, 0.75, u ) * ( 1.0 - swashFoam.z ) );
    }
    float keep = 1.0 - smoothstep( 2.0, 3.0, t / swashWave.x - k );
    if ( t >= w.w ) wet = max( wet, exp( -( t - w.w ) / swashShape.w ) * ( 1.0 - smoothstep( reach - swashShape.z, reach, d ) ) * keep );
  }
  float sheet = level > 0.0 ? 1.0 - smoothstep( level - swashShape.z, level, d ) : 0.0;
  foam = level > 0.0 ? foam * swashBubbles( p, lead ) : 0.0;
  return vec4( max( wet, sheet ), sheet, foam, d );
}
`;

export const SURF_HEAD = `
uniform vec4 surfA;
uniform vec4 surfB;
uniform vec4 surfC;
uniform vec4 surfTint;
uniform vec4 surfLook;

float surfAmp( float sc ) {
  if ( sc > surfA.z ) return mix( surfB.y, surfB.x, smoothstep( surfA.z, surfA.y, sc ) ) * ( 1.0 - smoothstep( surfA.y * 0.75, surfA.y, sc ) );
  return mix( surfA.w, surfB.y, max( sc, 0.0 ) / surfA.z );
}

vec4 surfAt( vec2 p, float s ) {
  float along = swashNoise( p / swashShape.x );
  float t = swashTime - along * swashWave.w;
  float n = floor( t / swashWave.x );
  float mean = ( swashReach.x + swashReach.y ) * 0.5;
  vec4 o = vec4( 0.0 );
  for ( int i = -1; i < 3; i++ ) {
    float k = n + float( i );
    vec4 w = swashWaveOf( k, along );
    float sc = surfA.x * ( w.x - t );
    if ( sc > surfA.y ) continue;
    if ( sc >= 0.0 ) {
      float x = s - sc;
      float a = x < 0.0 ? surfB.z : surfB.w;
      float shape = exp( -( x * x ) / ( a * a ) );
      float h = surfAmp( sc ) * ( w.z / mean ) * shape;
      if ( h > o.x ) o = vec4( h, o.y, h / surfB.y, h * -2.0 * x / ( a * a ) );
      float broken = 1.0 - smoothstep( surfA.z * 0.6, surfA.z * 1.4, sc );
      float band = smoothstep( -0.3, 0.0, x ) * ( 1.0 - smoothstep( 0.0, max( 0.05, surfC.x * broken ), x ) );
      o.y = max( o.y, broken * band * surfC.z );
    } else {
      float since = -sc / surfA.x;
      float band = smoothstep( -0.3, 0.0, s ) * ( 1.0 - smoothstep( 0.0, surfC.x + since * surfC.w, s ) );
      o.y = max( o.y, band * surfC.z * exp( -since / surfC.y ) );
    }
  }
  float calm = ( 1.0 - smoothstep( surfA.y * 0.8, surfA.y, s ) ) * smoothstep( 0.0, surfLook.w, s );
  return vec4( o.x * calm, o.y, o.z, o.w * calm );
}
`;

export const SWASH_APPLY = `
vec4 gSwash = vec4( 0.0 );
if ( gSand > 0.01 ) {
  gSwash = swashShore( vRockPos.xz ) * vec4( gSand, gSand, gSand, 1.0 );
  diffuseColor.rgb *= mix( 1.0, swashLook.x, gSwash.x );
  diffuseColor.rgb = mix( diffuseColor.rgb, swashFilm.rgb * diffuseColor.rgb * 2.2, gSwash.y * swashFilm.a );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.93, 0.95, 0.94 ), clamp( gSwash.z, 0.0, 1.0 ) );
}
`;

export const SWASH_ROUGH = `
roughnessFactor *= mix( 1.0, swashLook.y, gSwash.x );
roughnessFactor = mix( roughnessFactor, swashLook.z, gSwash.y * ( 1.0 - clamp( gSwash.z, 0.0, 1.0 ) ) );
`;

export const SURF_VERTEX = `
#include <begin_vertex>
{
  vec2 sp = ( modelMatrix * vec4( position, 1.0 ) ).xz;
  float sd = swashSigned( sp );
  if ( sd < 0.0 && -sd < surfA.y ) transformed.y += surfAt( sp, -sd ).x;
}
`;

export const SURF_FRAGMENT = `
{
  float sd = swashSigned( vWaterXz );
  if ( sd < 0.0 && -sd < surfA.y ) {
    vec4 surf = surfAt( vWaterXz, -sd );
    vec2 grad = vec2( swashSigned( vWaterXz + vec2( 0.35, 0.0 ) ), swashSigned( vWaterXz + vec2( 0.0, 0.35 ) ) ) - sd;
    vec2 dir = grad / max( length( grad ), 1e-4 );
    wNormal = normalize( wNormal * 2.0 - 1.0 + vec3( surf.w * dir.x, -surf.w * dir.y, 0.0 ) * surfLook.x ) * 0.5 + 0.5;
    float crest = clamp( surf.z, 0.0, 1.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, surfTint.rgb, crest * surfTint.a );
    diffuseColor.rgb = mix( diffuseColor.rgb, waterDeep, clamp( surf.w * 2.0, 0.0, 1.0 ) * surfLook.y );
    diffuseColor.a = mix( diffuseColor.a, 1.0, crest * surfLook.z );
    wFoam = max( wFoam, surf.y * swashBubbles( vWaterXz + vec2( 0.05, 0.03 ) * swashTime, 0.0 ) );
  }
}
`;
