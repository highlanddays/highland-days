import { AVATAR } from '../../config/world';
import { smooth } from './pose';

export const MOODS = ['neutral', 'smile', 'sad', 'surprised'] as const;
export type Mood = (typeof MOODS)[number];

export interface FaceLook {
  close: number;
  curve: number;
  slant: number;
  mouth: number;
  smile: number;
  open: number;
  width: number;
}

const FACE = AVATAR.face;

export interface FaceMarks {
  eyes: readonly [number, number, number, number];
  eye: readonly [number, number];
  mouth: readonly [number, number];
  lips: readonly [number, number];
  front?: number;
  skin?: string;
  keep?: number;
  painted?: boolean;
}

const numbers = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) && value.length === length && value.every((v) => typeof v === 'number' && Number.isFinite(v));

export function readFaceMarks(extras: unknown): FaceMarks | null {
  const face = (extras as { face?: unknown } | null | undefined)?.face;
  if (!face || typeof face !== 'object') return null;
  const { eyes, eye, mouth, lips, front, skin, keep, painted } = face as Record<string, unknown>;
  if (!numbers(eyes, 4) || !numbers(eye, 2) || !numbers(mouth, 2) || !numbers(lips, 2)) return null;
  if (typeof front !== 'number' || typeof skin !== 'string' || !/^#[0-9a-f]{6}$/i.test(skin)) return null;
  return {
    eyes: [eyes[0] ?? 0, eyes[1] ?? 0, eyes[2] ?? 0, eyes[3] ?? 0],
    eye: [eye[0] ?? 0, eye[1] ?? 0],
    mouth: [mouth[0] ?? 0, mouth[1] ?? 0],
    lips: [lips[0] ?? 0, lips[1] ?? 0],
    front,
    skin,
    ...(typeof keep === 'number' && keep > 0 && keep < 2 ? { keep } : {}),
    ...(painted === true ? { painted } : {}),
  };
}
export const mouthMarks = (mark: FaceMarks): [number, number, number, number] => [
  mark.mouth[0],
  mark.mouth[1],
  mark.lips[0],
  mark.painted ? -mark.lips[1] : mark.lips[1],
];

const KEYS = ['close', 'curve', 'slant', 'mouth', 'smile', 'open', 'width'] as const;

export const moodLook = (mood: Mood): FaceLook => ({ ...FACE.moods[mood] });

export function mixLook(a: FaceLook, b: FaceLook, k: number): FaceLook {
  const out = { ...a };
  for (const key of KEYS) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
}

const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const BLINK = FACE.blink;
const SLOT = (BLINK.gap[0] + BLINK.gap[1]) / 2;
const SPREAD = SLOT - BLINK.gap[0];
export const BLINK_LENGTH = BLINK.close + BLINK.hold + BLINK.open;

function lid(u: number): number {
  if (u < 0 || u > BLINK_LENGTH) return 0;
  if (u < BLINK.close) return smooth(u / BLINK.close);
  if (u < BLINK.close + BLINK.hold) return 1;
  return 1 - smooth((u - BLINK.close - BLINK.hold) / BLINK.open);
}

export const blinkStart = (slot: number): number => BLINK.first + slot * SLOT + hash(slot) * SPREAD;

export function blinkAt(time: number): number {
  if (time < BLINK.first) return 0;
  const slot = Math.floor((time - BLINK.first) / SLOT);
  let shut = 0;
  for (const k of [slot - 1, slot]) {
    if (k < 0) continue;
    const u = time - blinkStart(k);
    shut = Math.max(shut, lid(u));
    if (hash(k + 71) < BLINK.double) shut = Math.max(shut, lid(u - BLINK_LENGTH - 0.06));
  }
  return shut;
}

export function talkAt(time: number): number {
  const beat = time * FACE.talk.rate;
  const syllable = Math.floor(beat);
  return Math.sin(Math.PI * (beat - syllable)) * (0.4 + 0.6 * hash(syllable + 13));
}

export class FaceRig {
  private mood: Mood = 'neutral';
  private from: FaceLook = moodLook('neutral');
  private since = -FACE.blend;
  private talking = false;
  private readonly start: number;
  clock: number;

  constructor(start = 0) {
    this.start = start;
    this.clock = start;
  }

  set(mood: Mood, talking: boolean): void {
    this.talking = talking;
    if (mood === this.mood) return;
    this.from = this.base();
    this.mood = mood;
    this.since = this.clock;
  }

  advance(dt: number): void {
    this.clock += dt;
  }

  reset(): void {
    this.clock = this.start;
    this.from = moodLook(this.mood);
    this.since = -FACE.blend;
  }

  get state(): { mood: Mood; talking: boolean } {
    return { mood: this.mood, talking: this.talking };
  }

  private base(): FaceLook {
    return mixLook(this.from, moodLook(this.mood), smooth((this.clock - this.since) / FACE.blend));
  }

  look(): FaceLook {
    const base = this.base();
    const close = base.close + (1 - base.close) * blinkAt(this.clock);
    if (!this.talking) return { ...base, close };
    const smile = base.mouth > 0.5 ? base.smile : FACE.moods.neutral.smile;
    return {
      ...base,
      close,
      mouth: 1,
      smile,
      open: base.open * 0.35 + talkAt(this.clock) * FACE.talk.open,
      width: Math.max(base.width, FACE.talk.width),
    };
  }
}

export const FACE_NORMAL = `#define FACE_MATTE 0.9
#include <normal_fragment_maps>
normal = normalize(mix(normal, nonPerturbedNormal, faceCover));
normal = normalize(mix(normal, normalize(vFaceFront) * faceDirection, faceMatte));
roughnessFactor = mix(roughnessFactor, FACE_MATTE, max(faceCover, faceMatte));`;

export const FACE_VERTEX_HEAD = `uniform mat4 faceMatrix;\nvarying vec3 vFace;\nvarying vec3 vFaceFront;\n`;
export const FACE_VERTEX = `#include <begin_vertex>
vFace = (faceMatrix * vec4(position, 1.0)).xyz;
vec3 faceFront = -vec3(faceMatrix[0][1], faceMatrix[1][1], faceMatrix[2][1]);
#ifdef USE_SKINNING
faceFront = (skinMatrix * vec4(faceFront, 0.0)).xyz;
#endif
vFaceFront = normalMatrix * faceFront;`;

export const FACE_FRAGMENT_HEAD = `varying vec3 vFace;
varying vec3 vFaceFront;
uniform vec4 faceEyes;
uniform vec4 faceSize;
uniform vec4 faceMouth;
uniform vec4 faceLids;
uniform vec4 faceLips;
uniform vec3 faceSkin;
uniform vec3 faceLash;
uniform vec3 faceLip;
uniform vec3 faceInside;
uniform vec3 faceTongue;
`;

export const FACE_FRAGMENT = `
#define FACE_RIM 1.6
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
float faceCover = 0.0;
float faceMatte = 0.0;
{
  if (vFace.y < faceSize.z) {
    vec3 skin = diffuse * faceSkin;
    for (int i = 0; i < 2; i++) {
      vec2 c = i == 0 ? faceEyes.xy : faceEyes.zw;
      vec2 n = (vFace.xz - c) / faceSize.xy;
      float r = dot(n, n);
      if (r < FACE_RIM && faceLids.x > 0.001) {
        float side = c.x < 0.0 ? -1.0 : 1.0;
        float shut = faceLids.y * (1.0 - n.x * n.x) - 0.1;
        float upper = mix(1.05, shut, faceLids.x) - faceLids.z * n.x * side;
        float lower = mix(-1.05, shut, faceLids.x);
        float aa = fwidth(n.y) * 1.2 + 0.002;
        float covered = clamp(smoothstep(upper - aa, upper + aa, n.y) + 1.0 - smoothstep(lower - aa, lower + aa, n.y), 0.0, 1.0) * step(r, 1.0);
        covered = max(covered, faceLids.x * step(1.0, r) * (1.0 - smoothstep(1.15, FACE_RIM, r)) * (1.0 - smoothstep(0.2, 0.7, n.y - 0.6 * abs(n.x))));
        float lash = (1.0 - smoothstep(0.13 - aa, 0.13 + aa, abs(n.y - upper))) * (1.0 - smoothstep(0.75, 1.0, r)) * smoothstep(0.0, 0.25, faceLids.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, skin, covered);
        faceCover = max(faceCover, covered);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * faceLash, lash);
      }
    }
    vec2 m = (vFace.xz - faceMouth.xy) / abs(faceMouth.zw);
    if (faceMouth.w < 0.0) {
      float zone = (1.0 - smoothstep(3.0, 4.0, abs(m.x))) * (1.0 - smoothstep(1.6, 2.4, abs(m.y)));
      float glow = dot(diffuseColor.rgb, LUMA) / max(dot(skin, LUMA), 0.01);
      faceMatte = zone * smoothstep(1.1, 1.3, glow);
    }
    if (faceLips.x > 0.001 && faceMouth.w > 0.0 && abs(m.x) < 1.6 && abs(m.y) < 2.4) {
      vec3 texel = diffuseColor.rgb;
      float aa = fwidth(m.y) * 1.2 + 0.004;
      float box = (1.0 - smoothstep(1.2, 1.5, abs(m.x))) * (1.0 - smoothstep(1.5, 2.2, abs(m.y)));
      diffuseColor.rgb = mix(diffuseColor.rgb, skin, box * faceLips.x);
      faceCover = max(faceCover, box * faceLips.x);
      float x = m.x / max(faceLips.w, 0.05);
      float span = sqrt(max(0.0, 1.0 - x * x));
      float mid = faceLips.y * (x * x - 0.4);
      float top = mid + faceLips.z * 0.25 * span;
      float bottom = mid - faceLips.z * 1.4 * span;
      float inner = step(abs(x), 1.0) * smoothstep(bottom - aa, bottom + aa, m.y) * (1.0 - smoothstep(top - aa, top + aa, m.y));
      float tongue = 1.0 - smoothstep(bottom + 0.5 * (top - bottom) - aa, bottom + 0.5 * (top - bottom) + aa, m.y);
      float line = (1.0 - smoothstep(0.2 - aa, 0.2 + aa, min(abs(m.y - top), abs(m.y - bottom)))) * (1.0 - smoothstep(0.9, 1.04, abs(x)));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * mix(faceInside, faceTongue, tongue * 0.8), inner * faceLips.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * faceLip, line * faceLips.x);
      if (faceSize.w > 0.0) {
        float hair = smoothstep(faceSize.w * 0.8, faceSize.w, distance(texel, skin));
        diffuseColor.rgb = mix(diffuseColor.rgb, texel, hair);
        faceCover *= 1.0 - hair;
      }
    }
  }
}`;
