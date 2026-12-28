import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../config/balance';
import { SWIM } from '../../config/world';
import { blendMotion, bodyHeight, bodyYaw, facingOf, jumpHeight, stepJump, stepMotion, swimPose, yawOf, type PlayerMotion } from './logic';

const start: PlayerMotion = { x: 5, y: 5, facing: 's', anim: 'idle', animTime: 0 };
const bounds = { width: 10, height: 8 };

describe('facingOf', () => {
  it.each([
    [0, 1, 's'],
    [-1, 1, 'sw'],
    [-1, 0, 'w'],
    [-1, -1, 'nw'],
    [0, -1, 'n'],
    [1, -1, 'ne'],
    [1, 0, 'e'],
    [1, 1, 'se'],
  ] as const)('(%s, %s) → %s', (x, y, dir) => {
    expect(facingOf(x, y, 's')).toBe(dir);
  });
  it('diam mempertahankan arah terakhir; arah hampir lurus dibulatkan ke 8 arah', () => {
    expect(facingOf(0, 0, 'ne')).toBe('ne');
    expect(facingOf(0.95, 0.2, 's')).toBe('e');
  });
});

describe('stepMotion', () => {
  it('jalan & lari memakai kecepatan dari balance.ts', () => {
    const walk = stepMotion(start, { x: 1, y: 0 }, false, 0.5, bounds, PLAYER);
    expect(walk.x).toBeCloseTo(5 + PLAYER.walkSpeed * 0.5);
    expect(walk).toMatchObject({ facing: 'e', anim: 'walk' });
    const run = stepMotion(start, { x: 0, y: -1 }, true, 0.5, bounds, PLAYER);
    expect(run.y).toBeCloseTo(5 - PLAYER.runSpeed * 0.5);
    expect(run).toMatchObject({ facing: 'n', anim: 'run' });
  });
  it('tidak keluar tepi peta', () => {
    const far = stepMotion(start, { x: -1, y: 1 }, true, 10, bounds, PLAYER);
    expect(far.x).toBe(PLAYER.edgeMargin);
    expect(far.y).toBe(bounds.height - PLAYER.edgeMargin);
  });
  it('diam → idle, posisi & arah tetap; ganti animasi mengulang waktu animasi', () => {
    const walking = stepMotion(start, { x: 0, y: 1 }, false, 0.3, bounds, PLAYER);
    const walking2 = stepMotion(walking, { x: 0, y: 1 }, false, 0.3, bounds, PLAYER);
    expect(walking.animTime).toBe(0);
    expect(walking2.animTime).toBeCloseTo(0.3);
    const idle = stepMotion(walking2, { x: 0, y: 0 }, false, 0.3, bounds, PLAYER);
    expect(idle).toMatchObject({ x: walking2.x, y: walking2.y, facing: 's', anim: 'idle', animTime: 0 });
  });
});

describe('fase langkah mengikuti jarak tempuh (P1B-08a4)', () => {
  const rules = { ...PLAYER, stride: { walk: 0.6, run: 1.2 }, shuffle: 0.35 };
  it('satu siklus langkah per panjang langkah, setengah gas berarti langkah setengah cepat', () => {
    const full = stepMotion(start, { x: 1, y: 0 }, false, 0.1, bounds, rules);
    expect(full.gait).toBeCloseTo((PLAYER.walkSpeed * 0.1) / 0.6, 6);
    const half = stepMotion(start, { x: 0.5, y: 0 }, false, 0.1, bounds, rules);
    expect(half.gait).toBeCloseTo((full.gait ?? 0) / 2, 6);
    const run = stepMotion(start, { x: 0, y: 1 }, true, 0.1, bounds, rules);
    expect(run.gait).toBeCloseTo((PLAYER.runSpeed * 0.1) / 1.2, 6);
  });
  it('terhalang tembok: melangkah pelan di tempat, diam: fase tidak maju', () => {
    const wall = stepMotion(start, { x: 1, y: 0 }, false, 0.1, bounds, rules, (x, y, fx, fy) => x !== fx || y !== fy);
    expect(wall.x).toBe(start.x);
    expect(wall.gait).toBeCloseTo((PLAYER.walkSpeed * 0.1 * 0.35) / 0.6, 6);
    const still = stepMotion({ ...start, gait: 2.3 }, { x: 0, y: 0 }, false, 0.1, bounds, rules);
    expect(still.gait).toBe(2.3);
    expect(stepMotion(start, { x: 1, y: 0 }, false, 0.1, bounds, PLAYER).gait).toBeUndefined();
  });
});

describe('jeda belok', () => {
  const moving: PlayerMotion = { ...start, facing: 'sw', anim: 'walk' };
  it('dari diam langsung berbalik', () => {
    expect(stepMotion(start, { x: -1, y: 0 }, false, 0.016, bounds, PLAYER).facing).toBe('w');
  });
  it('saat bergerak, arah baru dipakai setelah ditahan turnDelay; melepas tombol diagonal tidak berurutan tetap menghadap diagonal', () => {
    const a = stepMotion(moving, { x: -1, y: 0 }, false, 0.016, bounds, PLAYER);
    expect(a.facing).toBe('sw');
    expect(stepMotion(a, { x: 0, y: 0 }, false, 0.016, bounds, PLAYER).facing).toBe('sw');
    let m = a;
    for (let i = 0; i < 5; i++) m = stepMotion(m, { x: -1, y: 0 }, false, 0.016, bounds, PLAYER);
    expect(m.facing).toBe('w');
    expect(m.turn).toBeUndefined();
  });
  it('frame lambat (dt besar) tetap butuh minimal 2 frame untuk berbelok', () => {
    const slow = stepMotion(moving, { x: -1, y: 0 }, false, 0.1, bounds, PLAYER);
    expect(slow.facing).toBe('sw');
    expect(stepMotion(slow, { x: -1, y: 0 }, false, 0.1, bounds, PLAYER).facing).toBe('w');
  });
});

describe('yawOf', () => {
  it.each([
    ['s', 0],
    ['w', -Math.PI / 2],
    ['n', -Math.PI],
    ['e', (-3 * Math.PI) / 2],
  ] as const)('%s → model menghadap arah gerak', (dir, yaw) => {
    expect(yawOf(dir)).toBeCloseTo(yaw);
  });
  it('arah hadap sama dengan atan2 vektor gerak (sumbu z = selatan)', () => {
    const yaw = yawOf('sw');
    expect(Math.sin(yaw)).toBeCloseTo(-Math.SQRT1_2);
    expect(Math.cos(yaw)).toBeCloseTo(Math.SQRT1_2);
  });
});

describe('lompat', () => {
  const rules = { jumpTime: 0.5, jumpHeight: 0.6 };
  const idle: PlayerMotion = { x: 1, y: 1, facing: 's', anim: 'idle', animTime: 0 };

  it('mulai saat tombol ditekan, melengkung naik-turun, lalu mendarat', () => {
    let m = stepJump(idle, true, 0.016, rules);
    expect(m).toMatchObject({ air: 0, anim: 'jump' });
    expect(jumpHeight(m, rules)).toBe(0);
    m = stepJump(m, false, 0.25, rules);
    expect(jumpHeight(m, rules)).toBeCloseTo(0.6);
    m = stepJump(m, true, 0.2, rules);
    expect(m.air).toBeCloseTo(0.45);
    m = stepJump(m, false, 0.1, rules);
    expect(m.air).toBeUndefined();
    expect(m.anim).toBe('idle');
    expect(jumpHeight(m, rules)).toBe(0);
  });

  it('tidak bisa lompat ganda & tetap bisa bergerak di udara', () => {
    let m = stepJump(idle, true, 0, rules);
    m = stepMotion(m, { x: 1, y: 0 }, false, 0.1, { width: 10, height: 10 }, PLAYER);
    expect(m.air).toBe(0);
    m = stepJump(m, true, 0.1, rules);
    expect(m).toMatchObject({ anim: 'jump', air: 0.1 });
    expect(m.x).toBeGreaterThan(1);
  });
});

describe('berenang (P1B-06c)', () => {
  const at = (anim: PlayerMotion['anim'], animTime = 0.5): PlayerMotion => ({ x: 1, y: 1, facing: 's', anim, animTime });

  it('di air dalam: bergerak → renang, diam → mengapung tegak; waktu animasi lanjut, berganti → mulai dari nol', () => {
    expect(swimPose(at('swim'), at('walk', 0), true, 0.1)).toMatchObject({ anim: 'swim', animTime: 0.6 });
    expect(swimPose(at('swim'), at('run', 0), true, 0.1)).toMatchObject({ anim: 'swim', animTime: 0.6 });
    expect(swimPose(at('swim'), at('idle', 0), true, 0.1)).toMatchObject({ anim: 'tread', animTime: 0 });
    expect(swimPose(at('tread'), at('idle', 0), true, 0.1)).toMatchObject({ anim: 'tread', animTime: 0.6 });
  });

  it('di darat / air dangkal / saat melompat pose tidak diubah', () => {
    const walk = at('walk', 0);
    expect(swimPose(at('swim'), walk, false, 0.1)).toBe(walk);
    const air = { ...at('jump'), air: 0.2 };
    expect(swimPose(at('jump'), air, true, 0.1)).toBe(air);
  });

  it('renang: pinggul di bawah permukaan (kepala muncul, kaki menjulur di air); mengapung: sebatas bahu, tidak menembus dasar', () => {
    expect(bodyHeight('swim', -1, 0, SWIM) + SWIM.hip).toBeCloseTo(-SWIM.lie);
    expect(bodyHeight('swim', -0.4, 0, SWIM)).toBeLessThan(-0.4);
    expect((1.6 - SWIM.hip) * Math.cos(SWIM.pitch) - SWIM.lie).toBeGreaterThan(0.2);
    expect(bodyHeight('tread', -2, 0, SWIM)).toBeCloseTo(-SWIM.tread);
    expect(bodyHeight('tread', -0.5, 0, SWIM)).toBe(-0.5);
    expect(bodyHeight('walk', -0.3, 0, SWIM)).toBe(-0.3);
    expect(SWIM.tread).toBeLessThan(1.6 * 0.8);
  });
});

describe('blendMotion (interpolasi tampilan langkah tetap)', () => {
  const a: PlayerMotion = { x: 0, y: 0, facing: 's', anim: 'walk', animTime: 1, air: 0.1 };
  const b: PlayerMotion = { x: 2, y: -4, facing: 'e', anim: 'walk', animTime: 1.5, air: 0.3 };

  it('posisi, waktu animasi & tinggi lompat di antara dua langkah; arah ikut langkah terbaru', () => {
    const m = blendMotion(a, b, 0.25);
    expect(m.x).toBeCloseTo(0.5);
    expect(m.y).toBeCloseTo(-1);
    expect(m.animTime).toBeCloseTo(1.125);
    expect(m.air).toBeCloseTo(0.15);
    expect(m.facing).toBe('e');
  });

  it('t = 1 atau langkah sama memakai langkah terbaru apa adanya', () => {
    expect(blendMotion(a, b, 1)).toBe(b);
    expect(blendMotion(b, b, 0.3)).toBe(b);
  });

  it('animasi berganti atau lompatan baru mulai tidak dicampur', () => {
    const run: PlayerMotion = { ...b, anim: 'run', animTime: 0.05, air: undefined };
    const m = blendMotion(a, run, 0.5);
    expect(m.animTime).toBe(0.05);
    expect(m.air).toBeUndefined();
    const again = blendMotion({ ...a, air: 0.5 }, { ...b, air: 0.02 }, 0.5);
    expect(again.air).toBe(0.02);
  });
});

describe('badan menghadap tepat ke arah jalan (P1B-45)', () => {
  const wide = { width: 100, height: 100 };
  const from: PlayerMotion = { x: 50, y: 50, facing: 's', anim: 'idle', animTime: 0 };
  const turn = (x: number, y: number, yaw: number) => ({
    x: x * Math.cos(yaw) - y * Math.sin(yaw),
    y: x * Math.sin(yaw) + y * Math.cos(yaw),
  });
  const unit = (x: number, y: number) => ({ x: x / Math.hypot(x, y), y: y / Math.hypot(x, y) });
  const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const walk = (move: { x: number; y: number }, running: boolean, seconds = 1) => {
    let m = from;
    for (let t = 0; t < seconds; t += 1 / 60) m = stepMotion(m, move, running, 1 / 60, wide, PLAYER);
    return m;
  };

  it.each([
    ['W', 0, -1],
    ['W+A', -1, -1],
    ['W+D', 1, -1],
    ['S+A', -1, 1],
  ] as const)('%s dengan kamera diputar: badan sejajar arah gerak, jalan maupun lari', (_, kx, ky) => {
    for (const yaw of [0, 0.3, -0.7, 1.9])
      for (const running of [false, true]) {
        const move = turn(unit(kx, ky).x, unit(kx, ky).y, yaw);
        const m = walk(move, running);
        const travelled = Math.atan2(m.x - from.x, m.y - from.y);
        expect(angle(bodyYaw(m), travelled)).toBeLessThan(1e-6);
        expect(facingOf(Math.sin(bodyYaw(m)), Math.cos(bodyYaw(m)), m.facing)).toBe(m.facing);
      }
  });

  it('W+A menghadapkan badan serong 45° dari arah W', () => {
    const straight = bodyYaw(walk({ x: 0, y: -1 }, false));
    const diagonal = bodyYaw(walk(unit(-1, -1), false));
    expect(angle(straight, diagonal)).toBeCloseTo(Math.PI / 4, 6);
  });

  it('melepas dua tombol tidak bersamaan tidak membelokkan badan', () => {
    let m = walk(unit(1, -1), false);
    const diagonal = bodyYaw(m);
    m = stepMotion(m, { x: 1, y: 0 }, false, 1 / 60, wide, PLAYER);
    m = stepMotion(m, { x: 0, y: 0 }, false, 1 / 60, wide, PLAYER);
    expect(angle(bodyYaw(m), diagonal)).toBeLessThan(1e-6);
  });

  it('tanpa arah gerak, badan mengikuti arah hadap yang ditetapkan', () => {
    expect(bodyYaw({ facing: 'e' })).toBe(yawOf('e'));
  });
});
