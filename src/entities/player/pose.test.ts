import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../config/balance';
import { AVATAR } from '../../config/world';
import { blendPose, gaitRate, poseOf, smooth, type Pose } from './pose';

const bone = (pose: Pose, name: keyof Pose['bones']) => pose.bones[name] ?? [0, 0, 0];

describe('pose prosedural karakter maskot (P1B-08a2)', () => {
  it('diam: tangan turun santai & simetris kiri-kanan, siku sedikit menekuk, napas pelan', () => {
    const pose = poseOf('idle', 0.4);
    const [lx, ly, lz] = bone(pose, 'leftUpperArm');
    const [rx, ry, rz] = bone(pose, 'rightUpperArm');
    expect(lz).toBeLessThan(-1);
    expect(rz).toBeCloseTo(-lz, 6);
    expect(rx).toBeCloseTo(lx, 6);
    expect(ry).toBeCloseTo(-ly, 6);
    expect(bone(pose, 'leftLowerArm')[1]).toBeCloseTo(-AVATAR.rest.elbow, 6);
    const half = poseOf('idle', AVATAR.idle.period / 4);
    expect(bone(half, 'chest')[0]).toBeCloseTo(AVATAR.idle.chest, 6);
    expect(pose.lift).toBe(0);
  });

  it('jalan & lari: kaki bergantian, tangan berlawanan kaki, irama mengikuti kecepatan (kaki tidak meluncur)', () => {
    for (const kind of ['walk', 'run'] as const) {
      const quarter = 1 / gaitRate(kind) / 4;
      const pose = poseOf(kind, quarter);
      const left = bone(pose, 'leftUpperLeg')[0];
      expect(left).toBeCloseTo(-AVATAR.gait[kind].leg, 6);
      expect(bone(pose, 'rightUpperLeg')[0]).toBeCloseTo(AVATAR.gait[kind].leg, 6);
      expect(bone(pose, 'leftUpperArm')[0]).toBeGreaterThan(0);
      expect(bone(pose, 'rightUpperArm')[0]).toBeLessThan(0);
      const later = poseOf(kind, quarter * 3);
      expect(bone(later, 'leftUpperLeg')[0]).toBeCloseTo(AVATAR.gait[kind].leg, 6);
      expect(pose.lift).toBeLessThanOrEqual(0);
    }
    expect(gaitRate('walk')).toBeCloseTo(PLAYER.walkSpeed / AVATAR.gait.walk.cycle, 6);
    expect(gaitRate('run')).toBeGreaterThan(gaitRate('walk') * 0.9);
    expect(bone(poseOf('run', 0.1), 'spine')[0]).toBeGreaterThan(bone(poseOf('walk', 0.1), 'spine')[0]);
  });

  it('lompat: kaki terlipat & tangan terangkat paling tinggi di puncak, kembali lurus saat mendarat', () => {
    const top = poseOf('jump', PLAYER.jumpTime / 2);
    const start = poseOf('jump', 0);
    expect(bone(top, 'leftUpperLeg')[0]).toBeCloseTo(-AVATAR.jump.tuck, 6);
    expect(bone(top, 'leftLowerLeg')[0]).toBeCloseTo(AVATAR.jump.knee, 6);
    expect(Math.abs(bone(top, 'leftUpperArm')[2])).toBeLessThan(Math.abs(bone(start, 'leftUpperArm')[2]));
    expect(bone(poseOf('jump', PLAYER.jumpTime), 'leftLowerLeg')[0]).toBeCloseTo(0, 6);
  });

  it('renang mengayuh tangan bergantian & kaki menendang; mengapung tangan merentang & kaki mengayuh', () => {
    const swim = poseOf('swim', AVATAR.swim.period / 4);
    expect(bone(swim, 'leftUpperArm')[0]).toBeCloseTo(Math.PI / 2, 6);
    expect(bone(swim, 'rightUpperArm')[0]).toBeCloseTo((3 * Math.PI) / 2, 6);
    expect(bone(swim, 'neck')[0]).toBeLessThan(0);
    const tread = poseOf('tread', 0);
    expect(Math.abs(bone(tread, 'leftUpperArm')[2])).toBeLessThan(AVATAR.rest.arm);
    expect(bone(tread, 'leftUpperLeg')[0]).toBeLessThan(0);
  });

  it('transisi antar gerak halus: campuran linear, ujungnya tepat pose asal & tujuan', () => {
    const a = poseOf('idle', 0);
    const b = poseOf('run', 0.2);
    const start = blendPose(a, b, 0);
    expect(bone(start, 'leftUpperArm')).toEqual(bone(a, 'leftUpperArm'));
    expect(start.lift).toBe(a.lift);
    expect(blendPose(a, b, 1)).toBe(b);
    const mid = blendPose(a, b, 0.5);
    expect(bone(mid, 'spine')[0]).toBeCloseTo((bone(a, 'spine')[0] + bone(b, 'spine')[0]) / 2, 6);
    expect(mid.lift).toBeCloseTo((a.lift + b.lift) / 2, 6);
    expect(smooth(-1)).toBe(0);
    expect(smooth(0.5)).toBe(0.5);
    expect(smooth(2)).toBe(1);
  });
});
