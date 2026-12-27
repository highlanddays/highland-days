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
  shift?: number;
  seat?: number;
}

export interface Legs {
  hip: number;
  thigh: number;
  shin: number;
  ankle: number;
  toe: number;
  width: number;
}

export const DEFAULT_LEGS: Legs = { hip: 0.5, thigh: 0.24, shin: 0.2, ankle: 0.06, toe: 0.1, width: 0.16 };

export type IdleAct = 'look' | 'stretch' | 'fidget' | 'sit';
export const EMOTE_IDS = ['wave', 'nod', 'shake'] as const;
export type EmoteId = (typeof EMOTE_IDS)[number];
export type IdleCue = 'tap' | 'sit';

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

function breathe(time: number): Pose {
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

const ACTS = AVATAR.acts;

const layer = (base: Pose, bones: Pose['bones'], extra: Partial<Pose> = {}): Pose => ({
  ...base,
  bones: { ...base.bones, ...bones },
  ...extra,
});

function look(u: number, base: Pose): Pose {
  const { yaw, neck, tilt } = ACTS.look;
  const s = Math.sin(TAU * u);
  const turn = yaw * Math.sign(s) * Math.sqrt(Math.abs(s));
  return layer(base, {
    neck: [0, turn * neck, 0],
    head: [0, turn * (1 - neck), tilt * Math.abs(s)],
    chest: [0, turn * 0.15, 0],
  });
}

function stretch(u: number, base: Pose): Pose {
  const { arms, spread, lean } = ACTS.stretch;
  const k = Math.sqrt(Math.sin(Math.PI * u));
  const pose = layer(base, { spine: [-lean * k, 0, 0], chest: [-lean * 0.5 * k, 0, 0], head: [-lean * 0.8 * k, 0, 0] });
  for (const [side] of SIDES)
    put(pose, side, {
      UpperArm: [-AVATAR.rest.forward - spread * k, 0, -AVATAR.rest.arm + arms * k],
      LowerArm: [0, -AVATAR.rest.elbow * (1 - k), 0],
      Fingers: [0, 0, -AVATAR.rest.fingers * (1 - k)],
    });
  return pose;
}

function fidget(u: number, base: Pose): Pose {
  const { taps, toe, strap, elbow, tug } = ACTS.fidget;
  const k = Math.sqrt(Math.sin(Math.PI * u));
  const pose = layer(base, { head: [0.12 * k, 0, 0] });
  put(pose, 'left', {
    UpperArm: [-strap * k - tug * Math.sin(TAU * 3 * u), 0, -AVATAR.rest.arm + 0.35 * k],
    LowerArm: [0, -AVATAR.rest.elbow - (elbow - AVATAR.rest.elbow) * k, 0],
    Fingers: [0, 0, -AVATAR.rest.fingers - 0.6 * k],
  });
  put(pose, 'right', { Foot: [-toe * Math.max(0, Math.sin(TAU * taps * u)), 0, 0] });
  return pose;
}

function seated(time: number): Pose {
  const { lean, leg, knee, raise, bend, arm, breath } = ACTS.sit;
  const b = Math.sin((TAU * time) / breath);
  const pose: Pose = {
    bones: { spine: [-lean, 0, 0], chest: [0.03 * b, 0, 0], neck: [lean * 0.5, 0, 0], head: [lean * 0.4 - 0.02 * b, 0, 0] },
    lift: 0,
    seat: 1,
  };
  put(pose, 'left', { UpperLeg: [-leg, 0, 0.1], LowerLeg: [knee, 0, 0], Foot: [0.2, 0, -0.1] });
  put(pose, 'right', { UpperLeg: [-leg - raise, 0, 0.12], LowerLeg: [bend, 0, 0], Foot: [-0.3, 0, -0.1] });
  for (const [side] of SIDES) put(pose, side, { ...rest(AVATAR.rest.arm - 0.15, -arm), LowerArm: [0, -0.15, 0] });
  return pose;
}

const window01 = (t: number, length: number): number =>
  t <= 0 || t >= length ? 0 : smooth(t / ACTS.fade) * smooth((length - t) / ACTS.fade);

const PLAYS = [
  ['look', look],
  ['stretch', stretch],
  ['fidget', fidget],
] as const;

export function idleAct(time: number): IdleAct | null {
  if (time >= ACTS.sit.at) return 'sit';
  for (const [name] of PLAYS) {
    const local = time - ACTS[name].at;
    if (local > 0 && local < ACTS[name].length) return name;
  }
  return null;
}

function idle(time: number): Pose {
  const base = breathe(time);
  if (time >= ACTS.sit.at) return blendPose(base, seated(time), smooth((time - ACTS.sit.at) / ACTS.sit.down));
  for (const [name, act] of PLAYS) {
    const { at, length } = ACTS[name];
    const w = window01(time - at, length);
    if (w > 0) return blendPose(base, act((time - at) / length, base), w);
  }
  return base;
}

export const calmTime = (time: number): number => time % AVATAR.idle.sway;

export function idleCues(from: number, to: number): IdleCue[] {
  const { at, length, taps } = ACTS.fidget;
  const marks: [number, IdleCue][] = Array.from({ length: taps }, (_, k) => [at + ((k + 0.5) / taps) * length, 'tap']);
  marks.push([ACTS.sit.at + ACTS.sit.down * ACTS.sit.cue, 'sit']);
  return marks.filter(([t]) => t > from && t <= to).map(([, cue]) => cue);
}

export type GaitKind = 'walk' | 'run';

const frac = (v: number): number => v - Math.floor(v);
const minJerk = (t: number): number => {
  const u = clamp01(t);
  return u * u * u * (10 - 15 * u + 6 * u * u);
};

export const strideOf = (kind: GaitKind): number => AVATAR.gait[kind].stride;

export function footfalls(from: number, to: number): number {
  if (!(to > from)) return 0;
  return Math.floor(to * 2) - Math.floor(from * 2);
}

export interface GaitPlan {
  half: number;
  hip: number;
}

export function gaitPlan(kind: GaitKind, legs: Legs): GaitPlan {
  const g = AVATAR.gait[kind];
  const leg = legs.thigh + legs.shin;
  const half = Math.min((g.stride * g.duty) / 2, g.reach * leg);
  const top = legs.ankle + Math.sqrt(Math.max(0, (leg * g.straight) ** 2 - half * half));
  return { half, hip: Math.min(legs.hip, top) - g.crouch * leg };
}

export interface FootPoint {
  z: number;
  y: number;
  pitch: number;
  planted: boolean;
}

export function footAt(kind: GaitKind, s: number, half: number): FootPoint {
  const g = AVATAR.gait[kind];
  const u = frac(s);
  if (u < g.duty) {
    const t = u / g.duty;
    const strike = 1 - smooth(t / g.flat);
    const push = smooth((t - g.heelOff) / (1 - g.heelOff));
    return { z: half * (1 - 2 * t), y: 0, pitch: -g.heel * strike + g.toe * push, planted: true };
  }
  const w = (u - g.duty) / (1 - g.duty);
  const rise = Math.sin(Math.PI * Math.pow(w, g.tuck));
  const lead = smooth((w - 0.55) / 0.45);
  return {
    z: -half + 2 * half * minJerk(w) - g.kick * rise * (1 - w),
    y: g.lift * rise,
    pitch: g.toe * (1 - smooth(w / 0.35)) - g.heel * 0.8 * lead,
    planted: false,
  };
}

export interface LegAngles {
  thigh: number;
  knee: number;
}

export function legIK(legs: Legs, dz: number, dy: number): LegAngles {
  const t = legs.thigh;
  const k = legs.shin;
  const d = Math.min(Math.max(Math.hypot(dz, dy), Math.abs(t - k) + 1e-4), (t + k) * 0.9999);
  const aim = Math.atan2(dz, -dy);
  const bend = Math.acos(Math.min(1, Math.max(-1, (t * t + d * d - k * k) / (2 * t * d))));
  const inner = Math.acos(Math.min(1, Math.max(-1, (t * t + k * k - d * d) / (2 * t * k))));
  return { thigh: aim + bend, knee: Math.PI - inner };
}

function ankleOf(legs: Legs, foot: FootPoint): { z: number; y: number } {
  const ball = legs.toe * 0.75;
  const heel = legs.toe * 0.3;
  if (foot.pitch >= 0) return { z: foot.z - ball * (1 - Math.cos(foot.pitch)), y: legs.ankle + foot.y + ball * Math.sin(foot.pitch) };
  return { z: foot.z + heel * (1 - Math.cos(foot.pitch)), y: legs.ankle + foot.y + heel * Math.sin(-foot.pitch) };
}

function swingOf(kind: GaitKind, s: number): number {
  const d = AVATAR.gait[kind].duty;
  const u = frac(s);
  return u < d ? Math.cos((Math.PI * u) / d) : -Math.cos((Math.PI * (u - d)) / (1 - d));
}

function gait(kind: GaitKind, phase: number, legs: Legs): Pose {
  const g = AVATAR.gait[kind];
  const plan = gaitPlan(kind, legs);
  const leg = legs.thigh + legs.shin;
  const u = frac(phase);
  const weight = Math.cos(TAU * (u - g.duty / 2));
  const bounce = Math.cos(2 * TAU * (u - g.duty / 2));
  const hip = plan.hip + g.bob * leg * (kind === 'walk' ? bounce : -bounce);
  const roll = g.roll * weight;
  const shift = g.sway * leg * Math.cos(TAU * (u - g.duty / 2 - g.armLag));
  const lean = shift / legs.hip;
  const twist = g.twist * swingOf(kind, u);
  const turn = g.twist * swingOf(kind, u - g.armLag);
  const nod = g.nod * Math.cos(2 * TAU * (u - g.duty / 2 - g.elbowLag));
  const pose: Pose = {
    bones: {
      hips: [g.lean * 0.7, twist, roll],
      spine: [g.lean * 0.2, -twist - turn * 0.25, -roll * 0.85],
      chest: [g.lean * 0.1, -turn * 0.25, -roll * 0.15 - lean * 0.4],
      neck: [-g.lean * 0.6, turn * 0.25, lean * 0.2],
      head: [-g.lean * 0.4 - nod, turn * 0.25, lean * 0.2],
    },
    lift: hip - legs.hip,
    shift,
  };
  for (const [side, offset] of SIDES) {
    const s = u + offset / TAU;
    const m = side === 'left' ? 1 : -1;
    const foot = footAt(kind, s, plan.half);
    const ankle = ankleOf(legs, foot);
    const ik = legIK(legs, ankle.z, ankle.y - hip);
    const thigh = -ik.thigh - g.lean * 0.7;
    const swing = swingOf(kind, s - g.armLag);
    const follow = swingOf(kind, s - g.elbowLag);
    put(pose, side, {
      ...rest(AVATAR.rest.arm - g.tuckArm, AVATAR.rest.forward),
      UpperLeg: [thigh, 0, -(roll + lean) * m + g.stance],
      LowerLeg: [ik.knee, 0, 0],
      Foot: [foot.pitch - (thigh + ik.knee) - g.lean * 0.7, 0, -g.stance + lean * m],
      UpperArm: [-AVATAR.rest.forward + g.arm * swing, 0, -(AVATAR.rest.arm - g.tuckArm) + g.flare * Math.abs(swing)],
      LowerArm: [0, -(g.elbow + g.pump * Math.max(0, -follow)), 0],
      Fingers: [0, 0, -(AVATAR.rest.fingers + g.fist)],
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

export function poseOf(anim: PlayerAnim, time: number, legs: Legs = DEFAULT_LEGS): Pose {
  switch (anim) {
    case 'walk':
    case 'run':
      return gait(anim, time, legs);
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

const EMOTE = AVATAR.emote;

export const emoteWeight = (time: number, length: number): number =>
  time <= 0 || time >= length ? 0 : smooth(time / EMOTE.fade) * smooth((length - time) / EMOTE.fade);

function emoteTarget(base: Pose, id: EmoteId, time: number): Pose {
  const [hx, hy, hz] = base.bones.head ?? ZERO;
  if (id === 'nod') {
    const e = EMOTE.nod;
    const p = e.pitch * (0.5 - 0.5 * Math.cos(TAU * e.rate * time));
    return layer(base, { neck: [p * e.neck, 0, 0], head: [hx + p * (1 - e.neck), hy, hz] });
  }
  if (id === 'shake') {
    const e = EMOTE.shake;
    const yaw = e.yaw * Math.sin(TAU * e.rate * time);
    return layer(base, { neck: [0, yaw * e.neck, 0], head: [hx, hy + yaw * (1 - e.neck), hz + e.tilt * Math.abs(yaw)] });
  }
  const e = EMOTE.wave;
  const s = Math.sin(TAU * e.rate * time);
  const pose = layer(base, { spine: [0, 0, -e.lean], head: [hx, hy, hz + e.lean] });
  put(pose, 'right', {
    UpperArm: [-e.forward, 0, -AVATAR.rest.arm + e.arm],
    LowerArm: [0, -e.elbow, e.lift + e.swing * s],
    Hand: [0, 0, e.hand * s],
    Fingers: [0, 0, 0],
  });
  return pose;
}

export function emotePose(base: Pose, id: EmoteId, time: number, length: number): Pose {
  const w = emoteWeight(time, length);
  return w > 0 ? blendPose(base, emoteTarget(base, id, time), w) : base;
}

export function blendPose(from: Pose, to: Pose, k: number): Pose {
  if (k >= 1) return to;
  const bones: Partial<Record<PoseBone, Euler3>> = {};
  for (const bone of new Set([...Object.keys(from.bones), ...Object.keys(to.bones)]) as Set<PoseBone>) {
    const a = from.bones[bone] ?? ZERO;
    const b = to.bones[bone] ?? ZERO;
    bones[bone] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  const seat = (from.seat ?? 0) + ((to.seat ?? 0) - (from.seat ?? 0)) * k;
  const shift = (from.shift ?? 0) + ((to.shift ?? 0) - (from.shift ?? 0)) * k;
  return { bones, lift: from.lift + (to.lift - from.lift) * k, ...(shift !== 0 ? { shift } : {}), ...(seat > 0 ? { seat } : {}) };
}
