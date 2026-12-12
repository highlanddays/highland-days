import { describe, expect, it } from 'vitest';
import { WORLD_CAMERA } from '../../config/world';
import { behind, CHASE_IDLE, steer, stepChase, wrapAngle, type ChaseState } from './chase';
import { cameraOffset, rotateVec } from './logic';

const rules = WORLD_CAMERA.chase;
const dt = 1 / 60;

function run(yaw: number, velocity: { x: number; y: number } | null, seconds: number, state: ChaseState = CHASE_IDLE) {
  let s = { yaw, state };
  for (let t = 0; t < seconds; t += dt) s = stepChase(s.yaw, s.state, velocity, false, dt, rules);
  return s;
}

describe('kamera ikut arah depan karakter (P1B-31a)', () => {
  it('yaw "di belakang" menaruh kamera berlawanan arah gerak, jadi pandangan ke depan karakter', () => {
    for (const heading of [
      { x: 1, y: 0 },
      { x: 0, y: -1 },
      { x: -0.6, y: 0.8 },
    ]) {
      const o = cameraOffset({ yaw: behind(heading), zoom: 1 }, 10, 0.7);
      const len = Math.hypot(o.x, o.z);
      expect(-o.x / len).toBeCloseTo(heading.x / Math.hypot(heading.x, heading.y), 6);
      expect(-o.z / len).toBeCloseTo(heading.y / Math.hypot(heading.x, heading.y), 6);
    }
  });

  it('wrapAngle selalu di (-π, π]', () => {
    for (const a of [0, 3.5, -3.5, 7 * Math.PI, -9.2]) {
      const w = wrapAngle(a);
      expect(w).toBeGreaterThanOrEqual(-Math.PI);
      expect(w).toBeLessThanOrEqual(Math.PI);
      expect(Math.cos(w)).toBeCloseTo(Math.cos(a), 9);
    }
  });

  it('berjalan ke samping: kamera berputar ke belakang karakter dalam beberapa detik, tanpa melompat', () => {
    const heading = { x: 3, y: 0 };
    let s = { yaw: 0, state: CHASE_IDLE };
    let biggest = 0;
    for (let t = 0; t < 4; t += dt) {
      const next = stepChase(s.yaw, s.state, heading, false, dt, rules);
      biggest = Math.max(biggest, Math.abs(wrapAngle(next.yaw - s.yaw)));
      s = next;
    }
    expect(Math.abs(wrapAngle(s.yaw - behind(heading)))).toBeLessThan(0.05);
    expect(biggest).toBeLessThanOrEqual(rules.maxTurn * dt + 1e-9);
  });

  it('jeda sebentar sebelum mulai berputar & diam = kamera tetap', () => {
    const early = run(0, { x: 3, y: 0 }, rules.delay * 0.8);
    expect(early.yaw).toBe(0);
    expect(run(1.2, null, 3).yaw).toBe(1.2);
    expect(run(1.2, { x: 0.01, y: 0 }, 3).yaw).toBe(1.2);
  });

  it('berjalan ke arah kamera berputar lebih pelan daripada berjalan ke samping', () => {
    const side = run(0, { x: 3, y: 0 }, rules.delay + 0.5);
    const back = run(0, { x: 0.05, y: 3 }, rules.delay + 0.5);
    expect(Math.abs(back.yaw)).toBeLessThan(Math.abs(side.yaw) * 0.6);
    expect(run(0, { x: 0.05, y: 3 }, 12).yaw).not.toBeCloseTo(0, 1);
  });

  it('putar manual menunda putar otomatis', () => {
    let s = stepChase(0.4, CHASE_IDLE, { x: 3, y: 0 }, true, dt, rules);
    for (let t = 0; t < rules.pause * 0.9; t += dt) s = stepChase(s.yaw, s.state, { x: 3, y: 0 }, false, dt, rules);
    expect(s.yaw).toBe(0.4);
    for (let t = 0; t < 2; t += dt) s = stepChase(s.yaw, s.state, { x: 3, y: 0 }, false, dt, rules);
    expect(s.yaw).not.toBe(0.4);
  });
});

describe('arah tombol dikunci selama ditekan', () => {
  it('menahan tombol yang sama memakai yaw saat mulai ditekan, jadi tidak berputar-putar', () => {
    const right = { x: 1, y: 0 };
    let lock = steer(null, right, 0, rules);
    lock = steer(lock, right, 1.1, rules);
    expect(lock?.yaw).toBe(0);
    const world = rotateVec(right, lock?.yaw ?? 0);
    expect(world.x).toBeCloseTo(1, 9);
  });

  it('ganti tombol / lepas tombol mengunci ulang ke arah kamera sekarang', () => {
    let lock = steer(null, { x: 1, y: 0 }, 0, rules);
    lock = steer(lock, { x: 0, y: -1 }, 1.1, rules);
    expect(lock?.yaw).toBe(1.1);
    expect(steer(lock, { x: 0, y: 0 }, 2, rules)).toBeNull();
    expect(steer(null, { x: 0, y: -1 }, 2, rules)?.yaw).toBe(2);
  });

  it('goyangan kecil joystick tidak mengunci ulang', () => {
    const lock = steer(null, { x: 0, y: -1 }, 0.3, rules);
    const wobble = { x: Math.sin(0.2), y: -Math.cos(0.2) };
    expect(steer(lock, wobble, 1.5, rules)?.yaw).toBe(0.3);
  });
});
