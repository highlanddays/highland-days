import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../config/balance';
import { AVATAR, STAIRS } from '../../config/world';
import { stairCount } from '../../world/map/logic';
import type { PlayerAnim } from './logic';
import { DEFAULT_LEGS, gaitPlan, poseOf, strideOf, type Legs } from './pose';
import { ankleAt, followHeight, footSpot, raiseFeet, soleAt, stepFoot, swinging, type Follow, type Feet } from './stance';

const LEGS: Legs[] = [
  DEFAULT_LEGS,
  { hip: 0.4206, thigh: 0.1608, shin: 0.1127, ankle: 0.1516, toe: 0.1, width: 0.159 },
  { hip: 0.4009, thigh: 0.1672, shin: 0.0949, ankle: 0.144, toe: 0.1, width: 0.152 },
];
const COUNT = stairCount(1);
const RISE = 1 / COUNT;
const RUN = 2 / COUNT;
const stairs = (_x: number, z: number): number => Math.max(0, Math.min(COUNT, Math.floor((z + STAIRS.nosing) / RUN) + 1)) * RISE;
const slope = (z: number): number => {
  const t = Math.max(0, Math.min(COUNT, z / RUN));
  return t * RISE + STAIRS.body * RISE * Math.min(1, t / 2, (COUNT - t) / 2);
};

function climb(anim: 'walk' | 'run', speed: number, dir: 1 | -1, legs: Legs, surface = stairs, level = slope) {
  const dt = 1 / 60;
  let feet: Feet | null = null;
  let follow: Follow | null = null;
  const out: { under: number; gap: number; body: number; planted: boolean }[] = [];
  let travelled = 0;
  for (let z = dir > 0 ? -1 : 3; dir > 0 ? z < 3 : z > -1; z += dir * speed * dt) {
    travelled += speed * dt;
    const phase = travelled / strideOf(anim);
    const yaw = dir > 0 ? 0 : Math.PI;
    follow = followHeight(follow, level(z), 0, z, dt, 12);
    const pose = poseOf(anim, phase, legs);
    const next: Feet = { left: { y: 0, tilt: 0 }, right: { y: 0, tilt: 0 } };
    const floors = { left: 0, right: 0 };
    for (const side of ['left', 'right'] as const) {
      const spot = footSpot(
        surface,
        legs,
        { x: 0, z, yaw },
        side,
        ankleAt(pose, legs, side).z,
        swinging(anim, phase, side) ? AVATAR.feet.ahead : 0,
      );
      next[side] = stepFoot(feet?.[side] ?? null, spot, dt);
      floors[side] = spot.floor;
    }
    feet = next;
    const body = follow.height;
    const raised = raiseFeet(pose, legs, body, next);
    for (const side of ['left', 'right'] as const) {
      const sole = body + soleAt(raised, legs, side);
      out.push({ under: floors[side] - sole, gap: sole - floors[side], body, planted: !swinging(anim, phase, side) });
    }
  }
  return out;
}

describe('telapak menapak di anak tangga (P1B-52)', () => {
  const cases: ['walk' | 'run', number, 1 | -1][] = [
    ['walk', PLAYER.walkSpeed, 1],
    ['walk', PLAYER.walkSpeed, -1],
    ['run', PLAYER.runSpeed, 1],
    ['run', PLAYER.runSpeed, -1],
  ];
  it.each(cases)('%s %d m/dtk arah %d: telapak tidak pernah di bawah permukaan', (anim, speed, dir) => {
    for (const legs of LEGS) expect(Math.max(...climb(anim, speed, dir, legs).map((s) => s.under))).toBeLessThan(0.02);
  });

  it.each(cases)('%s %d m/dtk arah %d: badan naik-turun mulus tanpa sentakan', (anim, speed, dir) => {
    const bodies = climb(anim, speed, dir, DEFAULT_LEGS)
      .filter((_, i) => i % 2 === 0)
      .map((s) => s.body);
    const most = Math.max(...bodies.slice(1).map((b, i) => Math.abs(b - (bodies[i] ?? b))));
    expect(most).toBeLessThan((speed / 60) * (RISE / RUN) + 0.012);
  });

  it('lutut menekuk untuk telapak yang lebih tinggi, arah telapak tetap', () => {
    const pose = poseOf('idle', 0);
    const up = raiseFeet(pose, DEFAULT_LEGS, 0, { left: { y: 0.1, tilt: 0 }, right: { y: 0, tilt: 0 } });
    expect(ankleAt(up, DEFAULT_LEGS, 'left').y - ankleAt(pose, DEFAULT_LEGS, 'left').y).toBeCloseTo(0.1, 2);
    expect(up.bones.leftLowerLeg?.[0] ?? 0).toBeGreaterThan(pose.bones.leftLowerLeg?.[0] ?? 0);
    const pitch = (p: typeof pose) =>
      (['leftUpperLeg', 'leftLowerLeg', 'leftFoot'] as const).reduce((s, b) => s + (p.bones[b]?.[0] ?? 0), 0);
    expect(pitch(up)).toBeCloseTo(pitch(pose), 6);
    expect(up.bones.rightUpperLeg).toEqual(pose.bones.rightUpperLeg);
  });

  it('di tanah datar pose tidak berubah', () => {
    for (const anim of ['idle', 'walk', 'run'] satisfies PlayerAnim[]) {
      const pose = poseOf(anim, 0.3);
      expect(raiseFeet(pose, DEFAULT_LEGS, 0, { left: { y: 0, tilt: 0 }, right: { y: 0, tilt: 0 } })).toEqual(pose);
    }
    expect(gaitPlan('walk', DEFAULT_LEGS).half).toBeGreaterThan(0);
  });

  it.each(cases)('%s %d m/dtk arah %d di lereng rumput 50%%: tidak melayang & tidak terbenam', (anim, speed, dir) => {
    const hill = (_x: number, z: number) => z * 0.5;
    const level = (z: number) => z * 0.5;
    for (const legs of LEGS) {
      const planted = climb(anim, speed, dir, legs, hill, level).filter((s) => s.planted);
      expect(Math.max(...planted.map((s) => s.under))).toBeLessThan(0.05);
      const gaps = planted.map((s) => s.gap).sort((a, b) => a - b);
      expect(gaps[Math.floor(gaps.length / 2)]).toBeLessThan(0.03);
    }
  });

  it('telapak miring searah lereng, rata di anak tangga', () => {
    const at = { x: 0, z: 1, yaw: 0 };
    const spot = footSpot((_x, z) => z * 0.5, DEFAULT_LEGS, at, 'left', 0, 0);
    expect(spot.tilt).toBeCloseTo(Math.atan(0.5), 3);
    expect(spot.floor).toBeCloseTo(0.5, 6);
    expect(footSpot(stairs, DEFAULT_LEGS, at, 'left', 0, 0).tilt).toBe(0);
  });

  it('badan mengikuti lereng tanpa tertinggal, tapi melunakkan lompatan tinggi', () => {
    let f = followHeight(null, 0, 0, 0, null, 12);
    for (let i = 1; i <= 60; i++) f = followHeight(f, i * 0.03, 0, i * 0.06, 1 / 60, 12);
    expect(f.height).toBeCloseTo(1.8, 6);
    const jump = followHeight(f, 2.1, 0, 3.6, 1 / 60, 12);
    expect(jump.height).toBeLessThan(1.9);
    expect(jump.height).toBeGreaterThan(1.8);
  });
});
