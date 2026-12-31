import { AVATAR } from '../../config/world';
import type { PlayerAnim } from './logic';
import { footAt, legIK, type Legs, type Pose, type Side } from './pose';

export type Surface = (x: number, z: number) => number;
export interface FootHold {
  y: number;
  tilt: number;
}
export type Feet = Record<Side, FootHold>;

const F = AVATAR.feet;
const SIDES = ['left', 'right'] as const;

export interface Follow {
  height: number;
  ground: number;
  x: number;
  z: number;
}

export function followHeight(last: Follow | null, ground: number, x: number, z: number, dt: number | null, rate: number): Follow {
  if (dt === null || !last) return { height: ground, ground, x, z };
  const jump = ground - last.ground;
  const climb = Math.hypot(x - last.x, z - last.z) * F.climb + F.slack;
  const behind = last.height - last.ground - (Math.abs(jump) > climb ? jump : 0);
  return { height: ground + behind * Math.exp(-rate * dt), ground, x, z };
}

export const grounded = (anim: PlayerAnim): boolean => anim === 'idle' || anim === 'walk' || anim === 'run';

const pitchOf = (pose: Pose): number => pose.bones.hips?.[0] ?? 0;

export function ankleAt(pose: Pose, legs: Legs, side: Side): { z: number; y: number } {
  const thigh = -(pose.bones[`${side}UpperLeg`]?.[0] ?? 0) - pitchOf(pose);
  const shin = thigh - (pose.bones[`${side}LowerLeg`]?.[0] ?? 0);
  return {
    z: legs.thigh * Math.sin(thigh) + legs.shin * Math.sin(shin),
    y: -legs.thigh * Math.cos(thigh) - legs.shin * Math.cos(shin),
  };
}

export function soleAt(pose: Pose, legs: Legs, side: Side): number {
  const limb = (name: 'UpperLeg' | 'LowerLeg' | 'Foot') => pose.bones[`${side}${name}`]?.[0] ?? 0;
  const pitch = pitchOf(pose) + limb('UpperLeg') + limb('LowerLeg') + limb('Foot');
  const tip = pitch >= 0 ? legs.toe * 0.75 * Math.sin(pitch) : legs.toe * 0.3 * Math.sin(-pitch);
  return legs.hip + pose.lift + ankleAt(pose, legs, side).y - legs.ankle - tip;
}

export function raiseFeet(pose: Pose, legs: Legs, body: number, feet: Feet): Pose {
  const bones = { ...pose.bones };
  const top = -F.fold * (legs.thigh + legs.shin);
  const plans = SIDES.map((side) => {
    const by = feet[side].y - body;
    const up = by > 0 ? Math.max(0, by - Math.max(0, soleAt(pose, legs, side))) : by;
    const at = ankleAt(pose, legs, side);
    return { side, z: at.z, y: at.y + up, up, tilt: feet[side].tilt };
  });
  const rise = Math.max(0, ...plans.map((p) => p.y - top));
  for (const { side, z, y, up, tilt } of plans) {
    if (Math.max(Math.abs(up), Math.abs(tilt), rise) < F.still) continue;
    const ik = legIK(legs, z, y - rise);
    const [ux = 0, uy = 0, uz = 0] = bones[`${side}UpperLeg`] ?? [];
    const [kx = 0, ky = 0, kz = 0] = bones[`${side}LowerLeg`] ?? [];
    const [fx = 0, fy = 0, fz = 0] = bones[`${side}Foot`] ?? [];
    const thigh = -ik.thigh - pitchOf(pose);
    bones[`${side}UpperLeg`] = [thigh, uy, uz];
    bones[`${side}LowerLeg`] = [ik.knee, ky, kz];
    bones[`${side}Foot`] = [fx + ux + kx - thigh - ik.knee - tilt, fy, fz];
  }
  return { ...pose, bones, lift: pose.lift + rise };
}

export interface FootSpot {
  floor: number;
  ahead: number;
  tilt: number;
}

export function footSpot(
  surface: Surface,
  legs: Legs,
  body: { x: number; z: number; yaw: number },
  side: Side,
  reach: number,
  ahead: number,
): FootSpot {
  const [sin, cos] = [Math.sin(body.yaw), Math.cos(body.yaw)];
  const out = ((side === 'left' ? 1 : -1) * legs.width) / 2;
  const at = (z: number) => surface(body.x + out * cos + z * sin, body.z - out * sin + z * cos);
  const [heel, mid, toe] = F.sole;
  const [a, b, c] = [at(reach + heel * legs.toe), at(reach + mid * legs.toe), at(reach + toe * legs.toe)];
  const even = Math.abs((a + c) / 2 - b) < F.even;
  const floor = even ? a + ((c - a) * -heel) / (toe - heel) : Math.max(a, b, c);
  const tilt = even ? Math.max(-F.tilt, Math.min(F.tilt, Math.atan2(c - a, (toe - heel) * legs.toe))) : 0;
  return { floor, tilt, ahead: ahead > 0 ? Math.max(floor, at(reach + legs.toe + ahead)) : floor };
}

export const swinging = (anim: PlayerAnim, time: number, side: Side): boolean =>
  (anim === 'walk' || anim === 'run') && !footAt(anim, time + (side === 'left' ? 0 : 0.5), 0).planted;

export function stepFoot(last: FootHold | null, spot: FootSpot, dt: number | null): FootHold {
  if (dt === null || last === null) return { y: spot.floor, tilt: spot.tilt };
  const k = Math.exp(-F.ease * dt);
  return { y: Math.max(spot.floor, spot.ahead + (last.y - spot.ahead) * k), tilt: spot.tilt + (last.tilt - spot.tilt) * k };
}
