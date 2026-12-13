import { PLAYER } from '../../config/balance';
import { AVATAR } from '../../config/world';
import type { PlayerAnim } from './logic';

export type Euler3 = readonly [number, number, number];
export type Side = 'left' | 'right';
export type Limb = 'UpperArm' | 'LowerArm' | 'Hand' | 'UpperLeg' | 'LowerLeg' | 'Foot' | 'Fingers';
export type PoseBone = 'hips' | 'spine' | 'chest' | 'neck' | 'head' | `${Side}${Limb}`;

export interface Pose {
  bones: Partial<Record<PoseBone, Euler3>>;
  lift: number;
}

type Limbs = Partial<Record<Limb, Euler3>>;

const TAU = Math.PI * 2;
const SIDES: readonly (readonly [Side, number])[] = [
  ['left', 0],
  ['right', Math.PI],
];

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const smooth = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

function put(pose: Pose, side: Side, limbs: Limbs): void {
  const m = side === 'left' ? 1 : -1;
  for (const [limb, [x, y, z]] of Object.entries(limbs) as [Limb, Euler3][]) pose.bones[`${side}${limb}`] = [x, y * m, z * m];
}

const rest = (arm: number = AVATAR.rest.arm, forward: number = AVATAR.rest.forward): Limbs => ({
  UpperArm: [-forward, 0, -arm],
  LowerArm: [0, -AVATAR.rest.elbow, 0],
  Fingers: [0, 0, -AVATAR.rest.fingers],
});

function idle(time: number): Pose {
  const { period, chest, arm, head, sway, hip, knee, stance, tilt } = AVATAR.idle;
  const b = Math.sin((TAU * time) / period);
  const w = 0.85 + 0.15 * Math.sin((TAU * time) / sway);
  const pose: Pose = {
    bones: { hips: [0, 0, hip * w], spine: [0, 0, -hip * 0.6 * w], chest: [chest * b, 0, 0], head: [-head * b, 0, tilt * w] },
    lift: 0,
  };
  for (const [side] of SIDES) put(pose, side, rest(AVATAR.rest.arm - arm * b));
  put(pose, 'left', { UpperLeg: [-knee * 0.5 * w, 0, stance], LowerLeg: [knee * w, 0, 0], Foot: [-knee * 0.5 * w, 0, -stance] });
  put(pose, 'right', { UpperLeg: [0, 0, stance - hip * w], Foot: [0, 0, -stance + hip * w] });
  return pose;
}

export const gaitRate = (kind: 'walk' | 'run'): number => (kind === 'walk' ? PLAYER.walkSpeed : PLAYER.runSpeed) / AVATAR.gait[kind].cycle;

function gait(kind: 'walk' | 'run', time: number): Pose {
  const g = AVATAR.gait[kind];
  const phase = TAU * time * gaitRate(kind);
  const twist = g.twist * Math.sin(phase);
  const pose: Pose = {
    bones: { hips: [0, twist, 0], spine: [g.lean, -twist * 0.5, 0], chest: [0, -twist * 0.6, 0], neck: [-g.lean * 0.6, twist * 0.3, 0] },
    lift: (g.bob * (Math.cos(2 * phase) - 1)) / 2,
  };
  for (const [side, offset] of SIDES) {
    const s = Math.sin(phase + offset);
    const c = Math.cos(phase + offset);
    const leg = -g.leg * s;
    const knee = g.plant + g.knee * Math.max(0, c);
    put(pose, side, {
      ...rest(),
      UpperLeg: [leg, 0, 0],
      LowerLeg: [knee, 0, 0],
      Foot: [-(leg + knee) * 0.6, 0, 0],
      UpperArm: [-AVATAR.rest.forward + g.arm * s, 0, -AVATAR.rest.arm],
      LowerArm: [0, -g.elbow * (1 + 0.35 * Math.max(0, -s)), 0],
    });
  }
  return pose;
}

function jump(time: number): Pose {
  const j = AVATAR.jump;
  const k = Math.sin(Math.PI * clamp01(time / PLAYER.jumpTime));
  const pose: Pose = { bones: { spine: [j.crouch * 0.3 * k, 0, 0] }, lift: 0 };
  for (const [side, offset] of SIDES) {
    const tuck = j.tuck * k * (offset === 0 ? 1 : 0.7);
    const knee = j.knee * k * (offset === 0 ? 1 : 0.8);
    put(pose, side, {
      ...rest(AVATAR.rest.arm - j.arms * k, AVATAR.rest.forward + j.reach * k),
      UpperLeg: [-tuck, 0, 0],
      LowerLeg: [knee, 0, 0],
      Foot: [-(knee - tuck) * 0.4, 0, 0],
    });
  }
  return pose;
}

function swim(time: number): Pose {
  const w = AVATAR.swim;
  const phase = (TAU * time) / w.period;
  const pose: Pose = { bones: { neck: [-w.neck, 0, 0], head: [-w.neck * 0.4, 0, 0] }, lift: 0 };
  for (const [side, offset] of SIDES) {
    const p = (phase + offset) % TAU;
    const kick = w.kickRate * (phase + offset);
    put(pose, side, {
      ...rest(),
      UpperArm: [p, 0, -w.spread],
      LowerArm: [0, -0.3, 0],
      UpperLeg: [w.kick * Math.sin(kick), 0, 0],
      LowerLeg: [0.2 + 0.15 * Math.max(0, Math.cos(kick)), 0, 0],
      Foot: [0.5, 0, 0],
    });
  }
  return pose;
}

function tread(time: number): Pose {
  const t = AVATAR.tread;
  const phase = (TAU * time) / t.period;
  const pose: Pose = { bones: {}, lift: 0 };
  for (const [side, offset] of SIDES) {
    const p = phase + offset;
    put(pose, side, {
      ...rest(t.arm, 0.2),
      UpperArm: [-0.2, t.scull * Math.sin(phase), -t.arm],
      LowerArm: [0, -0.4, 0],
      UpperLeg: [-(t.leg + t.cycle * Math.sin(p)), 0, 0],
      LowerLeg: [t.knee + t.cycle * Math.cos(p), 0, 0],
      Foot: [0.3, 0, 0],
    });
  }
  return pose;
}

export function poseOf(anim: PlayerAnim, time: number): Pose {
  switch (anim) {
    case 'walk':
    case 'run':
      return gait(anim, time);
    case 'jump':
      return jump(time);
    case 'swim':
      return swim(time);
    case 'tread':
      return tread(time);
    case 'idle':
      return idle(time);
  }
}

const ZERO: Euler3 = [0, 0, 0];

export function blendPose(from: Pose, to: Pose, k: number): Pose {
  if (k >= 1) return to;
  const bones: Partial<Record<PoseBone, Euler3>> = {};
  for (const bone of new Set([...Object.keys(from.bones), ...Object.keys(to.bones)]) as Set<PoseBone>) {
    const a = from.bones[bone] ?? ZERO;
    const b = to.bones[bone] ?? ZERO;
    bones[bone] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  return { bones, lift: from.lift + (to.lift - from.lift) * k };
}
