import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../config/balance';
import { AVATAR } from '../../config/world';
import { blendPose, calmTime, emotePose, emoteWeight, gaitRate, idleAct, idleCues, poseOf, smooth, type Pose } from './pose';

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

describe('gerak diam bergantian (P1B-08a3)', () => {
  const ACTS = AVATAR.acts;
  const mid = (name: 'look' | 'stretch' | 'fidget') => ACTS[name].at + ACTS[name].length * 0.25;
  const gap = (a: Pose, b: Pose) =>
    Math.max(
      ...(Object.keys({ ...a.bones, ...b.bones }) as (keyof Pose['bones'])[]).flatMap((n) =>
        bone(a, n).map((v, i) => Math.abs(v - (bone(b, n)[i] ?? 0))),
      ),
    );

  it('urutan menurut lamanya diam: menoleh, menggeliat, merapikan tas sambil mengetuk kaki, lalu duduk', () => {
    expect(ACTS.look.at).toBeLessThan(ACTS.stretch.at);
    expect(ACTS.stretch.at).toBeLessThan(ACTS.fidget.at);
    expect(ACTS.fidget.at).toBeLessThan(ACTS.sit.at);
    expect(idleAct(ACTS.look.at - 1)).toBeNull();
    expect(idleAct(mid('look'))).toBe('look');
    expect(idleAct(mid('stretch'))).toBe('stretch');
    expect(idleAct(mid('fidget'))).toBe('fidget');
    expect(idleAct(ACTS.sit.at + 1)).toBe('sit');
    expect(idleAct(ACTS.sit.at + 600)).toBe('sit');
    for (const name of ['look', 'stretch', 'fidget'] as const) expect(ACTS[name].at + ACTS[name].length).toBeLessThan(ACTS.sit.at);
  });

  it('sebelum gerak pertama pose diam biasa, setelah gerak selesai kembali tepat ke pose diam', () => {
    const t = ACTS.look.at - 0.5;
    expect(gap(poseOf('idle', t), poseOf('idle', t % AVATAR.idle.sway))).toBeLessThan(1e-9);
    const after = ACTS.look.at + ACTS.look.length + 0.01;
    expect(bone(poseOf('idle', after), 'head')[1]).toBe(0);
  });

  it('menoleh: kepala berputar ke kiri lalu ke kanan, leher ikut sebagian', () => {
    const left = poseOf('idle', mid('look'));
    const right = poseOf('idle', ACTS.look.at + ACTS.look.length * 0.75);
    expect(bone(left, 'head')[1]).toBeGreaterThan(0.2);
    expect(bone(right, 'head')[1]).toBeLessThan(-0.2);
    expect(Math.abs(bone(left, 'neck')[1])).toBeGreaterThan(0);
  });

  it('menggeliat: kedua tangan terangkat di atas kepala & badan condong ke belakang, simetris', () => {
    const pose = poseOf('idle', ACTS.stretch.at + ACTS.stretch.length / 2);
    const left = bone(pose, 'leftUpperArm')[2];
    expect(left).toBeGreaterThan(1);
    expect(bone(pose, 'rightUpperArm')[2]).toBeCloseTo(-left, 6);
    expect(bone(pose, 'spine')[0]).toBeLessThan(0);
  });

  it('merapikan tali ransel: siku kiri menekuk tajam, ujung kaki kanan mengetuk-ngetuk', () => {
    const pose = poseOf('idle', ACTS.fidget.at + ACTS.fidget.length / 2);
    expect(bone(pose, 'leftLowerArm')[1]).toBeLessThan(-1.5);
    const toes = Array.from({ length: 40 }, (_, i) => bone(poseOf('idle', ACTS.fidget.at + 1 + i * 0.05), 'rightFoot')[0]);
    expect(Math.min(...toes)).toBeLessThan(-0.2);
    expect(Math.max(...toes)).toBeCloseTo(0, 6);
  });

  it('duduk di tanah: turun halus lalu tetap duduk selama diam (pinggul turun, kaki ke depan)', () => {
    const half = poseOf('idle', ACTS.sit.at + ACTS.sit.down / 2);
    expect(half.seat).toBeGreaterThan(0.2);
    expect(half.seat).toBeLessThan(0.8);
    for (const t of [ACTS.sit.at + ACTS.sit.down, ACTS.sit.at + 300]) {
      const pose = poseOf('idle', t);
      expect(pose.seat).toBeCloseTo(1, 6);
      expect(bone(pose, 'leftUpperLeg')[0]).toBeLessThan(-1.2);
      expect(bone(pose, 'leftUpperArm')[0]).toBeGreaterThan(0);
    }
  });

  it('tanpa lompatan pose: tiap batas gerak bersambung halus', () => {
    for (const name of ['look', 'stretch', 'fidget'] as const)
      for (const edge of [ACTS[name].at, ACTS[name].at + ACTS[name].length])
        expect(gap(poseOf('idle', edge - 0.01), poseOf('idle', edge + 0.01))).toBeLessThan(0.05);
    expect(gap(poseOf('idle', ACTS.sit.at - 0.01), poseOf('idle', ACTS.sit.at + 0.01))).toBeLessThan(0.05);
  });

  it('bangun dari duduk: campuran ikut menurunkan tempat duduk ke nol', () => {
    const sit = poseOf('idle', ACTS.sit.at + 10);
    const walk = poseOf('walk', 0);
    expect(blendPose(sit, walk, 0.5).seat).toBeCloseTo(0.5, 6);
    expect(blendPose(sit, walk, 1).seat).toBeUndefined();
  });

  it('isyarat suara: tiap ketukan kaki & saat pantat menyentuh tanah, sekali saja', () => {
    const all = idleCues(0, ACTS.sit.at + 100);
    expect(all.filter((c) => c === 'tap')).toHaveLength(ACTS.fidget.taps);
    expect(all.filter((c) => c === 'sit')).toHaveLength(1);
    expect(idleCues(0, ACTS.fidget.at)).toEqual([]);
    const ticks: string[] = [];
    for (let t = 0; t < ACTS.sit.at + 5; t += 1 / 60) ticks.push(...idleCues(t, t + 1 / 60));
    expect(ticks).toEqual(all);
  });

  it('saat tidur waktu diam diputar ulang supaya tidak menoleh, menggeliat, atau duduk', () => {
    for (const t of [0, 9, 21, 42, 61, 3600]) expect(idleAct(calmTime(t))).toBeNull();
  });
});

describe('pose emote (P1B-08c2)', () => {
  const base = poseOf('idle', 1);
  it('masuk & keluar halus: di awal dan akhir sama dengan pose dasar', () => {
    expect(emoteWeight(0, 2)).toBe(0);
    expect(emoteWeight(1, 2)).toBe(1);
    expect(emotePose(base, 'wave', 0, 2)).toBe(base);
    expect(emotePose(base, 'wave', 2, 2)).toBe(base);
  });

  it('melambai mengangkat lengan kanan dan mengayun lengan bawah', () => {
    const a = emotePose(base, 'wave', 0.9, 2.4).bones.rightUpperArm?.[2] ?? 0;
    expect(a).toBeLessThan((base.bones.rightUpperArm?.[2] ?? 0) - 1);
    const swings = [0.8, 0.9, 1, 1.1].map((t) => emotePose(base, 'wave', t, 2.4).bones.rightLowerArm?.[2] ?? 0);
    expect(Math.max(...swings) - Math.min(...swings)).toBeGreaterThan(AVATAR.emote.wave.swing);
    expect(emotePose(base, 'wave', 0.9, 2.4).bones.leftUpperArm).toEqual(base.bones.leftUpperArm);
  });

  it('mengangguk menunduk-naik, menggeleng menoleh kiri-kanan', () => {
    const nods = [0.3, 0.45, 0.6, 0.85].map((t) => emotePose(base, 'nod', t, 1.7).bones.head?.[0] ?? 0);
    expect(Math.max(...nods) - Math.min(...nods)).toBeGreaterThan(AVATAR.emote.nod.pitch * 0.4);
    const turns = [0.3, 0.45, 0.55, 0.65].map((t) => emotePose(base, 'shake', t, 1.7).bones.head?.[1] ?? 0);
    expect(Math.max(...turns)).toBeGreaterThan(0.1);
    expect(Math.min(...turns)).toBeLessThan(-0.1);
  });
});
