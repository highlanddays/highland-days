import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../config/balance';
import { WORLD_CAMERA } from '../../config/world';
import {
  cameraOffset,
  clampToBounds,
  clearReach,
  lowView,
  NEUTRAL,
  rotateVec,
  slopeRise,
  stepCamera,
  stepHeight,
  stepSpring,
  type CameraContext,
  type CameraInput,
} from './logic';

const rules = {
  minZoom: 0.5,
  maxZoom: 1.6,
  zoomStep: 0.1,
  rotateSpeed: 2,
  follow: 8,
  recenter: 3,
  maxPan: 6,
  panPerPixel: 0.002,
  edgeInset: 2,
};
const none: CameraInput = { rotate: 0, zoom: 0, pan: { x: 0, y: 0 }, twist: 0 };
const ctx: CameraContext = { target: { x: 10, y: 10 }, moving: false, bounds: { width: 40, height: 30 }, locked: false, distance: 13 };

describe('rotateVec (arah gerak relatif kamera)', () => {
  it('tanpa putaran tetap sama; diputar 90° tombol W jadi ke barat', () => {
    expect(rotateVec({ x: 0, y: -1 }, 0)).toEqual({ x: 0, y: -1 });
    const w = rotateVec({ x: 0, y: -1 }, Math.PI / 2);
    expect(w.x).toBeCloseTo(-1);
    expect(w.y).toBeCloseTo(0);
  });
});

describe('stepCamera', () => {
  it('langsung menempel ke pemain saat dt null, lalu mengikuti halus', () => {
    const snap = stepCamera(NEUTRAL, none, ctx, null, rules);
    expect(snap.focus).toEqual({ x: 10, y: 10 });
    const next = stepCamera(snap, none, { ...ctx, target: { x: 14, y: 10 } }, 1 / 60, rules);
    expect(next.focus.x).toBeGreaterThan(10);
    expect(next.focus.x).toBeLessThan(14);
  });

  it('zoom dibatasi min/maks', () => {
    let rig = NEUTRAL;
    for (let i = 0; i < 50; i++) rig = stepCamera(rig, { ...none, zoom: 1 }, ctx, 1 / 60, rules);
    expect(rig.zoom).toBe(1.6);
    for (let i = 0; i < 80; i++) rig = stepCamera(rig, { ...none, zoom: -1 }, ctx, 1 / 60, rules);
    expect(rig.zoom).toBe(0.5);
  });

  it('putar dengan kecepatan tetap per detik & dari gestur dua jari', () => {
    const rig = stepCamera(NEUTRAL, { ...none, rotate: 1 }, ctx, 0.5, rules);
    expect(rig.yaw).toBeCloseTo(1);
    expect(stepCamera(rig, { ...none, twist: -0.3 }, ctx, 0.1, rules).yaw).toBeCloseTo(0.7);
  });

  it('geser dengan seret mouse, dibatasi, lalu kembali ke pemain saat berjalan', () => {
    let rig = stepCamera(NEUTRAL, none, ctx, null, rules);
    rig = stepCamera(rig, { ...none, pan: { x: -100, y: 0 } }, ctx, null, rules);
    expect(rig.pan.x).toBeCloseTo(2.6);
    expect(rig.focus.x).toBeCloseTo(12.6);
    rig = stepCamera(rig, { ...none, pan: { x: -10000, y: 0 } }, ctx, null, rules);
    expect(Math.hypot(rig.pan.x, rig.pan.y)).toBeCloseTo(6);
    for (let i = 0; i < 120; i++) rig = stepCamera(rig, none, { ...ctx, moving: true }, 1 / 60, rules);
    expect(Math.abs(rig.pan.x)).toBeLessThan(0.1);
  });

  it('interior terkunci: tidak berputar/bergeser, zoom tetap bisa', () => {
    const rig = stepCamera(
      { ...NEUTRAL, yaw: 1 },
      { rotate: 1, zoom: 1, pan: { x: 50, y: 50 }, twist: 1 },
      { ...ctx, locked: true },
      0.1,
      rules,
    );
    expect(rig.yaw).toBe(0);
    expect(rig.pan).toEqual({ x: 0, y: 0 });
    expect(rig.focus).toEqual(ctx.target);
    expect(rig.zoom).toBeGreaterThan(1);
  });
});

describe('batas peta', () => {
  it('fokus tertahan di dalam peta, peta kecil dipusatkan', () => {
    expect(clampToBounds({ x: 0.5, y: 29 }, { width: 40, height: 30 }, 2)).toEqual({ x: 2, y: 28 });
    expect(clampToBounds({ x: 1, y: 1 }, { width: 3, height: 3 }, 2)).toEqual({ x: 1.5, y: 1.5 });
  });
});

describe('cameraOffset', () => {
  it('tanpa putaran kamera di selatan (z+), jarak sesuai zoom & pitch', () => {
    const o = cameraOffset({ yaw: 0, zoom: 1 }, 13, Math.PI / 4);
    expect(o.x).toBeCloseTo(0);
    expect(o.z).toBeCloseTo(13 * Math.SQRT1_2);
    expect(o.y).toBeCloseTo(13 * Math.SQRT1_2);
    expect(cameraOffset({ yaw: 0, zoom: 0.5 }, 13, Math.PI / 4).y).toBeCloseTo(6.5 * Math.SQRT1_2);
  });
});

describe('kamera rendah ala GTA SA (P1B-31b1)', () => {
  const low = { pitchDeg: 13, pitchFarDeg: 34, lift: 1.25, maxZoom: 2.2 };

  it('zoom normal tetap rendah membidik dada; zoom keluar menaikkan kamera; mode Tetap memakai pitch klasik', () => {
    const near = lowView(low, { pitchDeg: 40 }, 0.8);
    const mid = lowView(low, { pitchDeg: 40 }, 1.6);
    const far = lowView(low, { pitchDeg: 40 }, 2.2);
    expect(near.pitch).toBeCloseTo((13 * Math.PI) / 180, 6);
    expect(lowView(low, { pitchDeg: 40 }, 1).pitch).toBeCloseTo(near.pitch, 6);
    expect(mid.pitch).toBeGreaterThan(near.pitch);
    expect(far.pitch).toBeCloseTo((34 * Math.PI) / 180, 6);
    expect(near.lift).toBe(1.25);
    expect(lowView(null, { pitchDeg: 40 }, 1)).toEqual({ pitch: (40 * Math.PI) / 180, lift: 0 });
  });

  it('kamera ditarik mendekat saat bangunan menghalangi garis pemain → kamera', () => {
    const wall = [{ x: 4, y: -2, w: 2, h: 4 }];
    expect(clearReach({ x: 0, y: 0 }, { x: 10, y: 0 }, wall, 0)).toBeCloseTo(0.4, 6);
    expect(clearReach({ x: 0, y: 0 }, { x: 10, y: 0 }, wall, 0.5)).toBeCloseTo(0.35, 6);
    expect(clearReach({ x: 0, y: 0 }, { x: 0, y: 10 }, wall, 0.5)).toBe(1);
    expect(clearReach({ x: 0, y: 0 }, { x: 3, y: 0 }, wall, 0)).toBe(1);
  });

  it('bangunan tempat pemain berdiri (teras, dalam batas) tidak menarik kamera', () => {
    const porch = [{ x: -1, y: -1, w: 2, h: 2 }];
    expect(clearReach({ x: 0, y: 0 }, { x: 10, y: 0 }, porch, 0.3)).toBe(1);
  });

  it('garis sejajar sisi kotak di luar kotak tidak dianggap menabrak', () => {
    expect(clearReach({ x: 0, y: 5 }, { x: 10, y: 5 }, [{ x: 4, y: -2, w: 2, h: 4 }], 0)).toBe(1);
  });
});

describe('kamera di tanjakan & turunan (P1B-49)', () => {
  const { low } = WORLD_CAMERA;
  const pitch = lowView(low, WORLD_CAMERA, 1).pitch;
  const back = cameraOffset({ yaw: 0, zoom: 1 }, low.distance, pitch);
  const bumps = (z: number) => 0.12 * Math.sin(z * 4.1) + 0.05 * Math.sin(z * 11);
  const hill = (grade: number) => (_x: number, z: number) => z * grade + bumps(z);

  const walk = (grade: number, dt: number) => {
    const ground = hill(grade);
    let aim = { value: ground(0, 0), speed: 0 };
    let camera: ReturnType<typeof stepHeight> | null = null;
    let clamped = 0;
    const heights: number[] = [];
    for (let i = 0; i < 6 / dt; i++) {
      const z = -i * dt * PLAYER.runSpeed;
      aim = stepSpring(aim, ground(0, z), low.aimTime, dt);
      const from = { x: 0, y: aim.value + low.lift, z };
      camera = stepHeight(camera, from.y + back.y, slopeRise(from, back, low.along, low.clearance, ground), low.riseTime, low.snap, dt);
      const y = camera.height;
      if (y < ground(0, z + back.z) + low.safety) clamped++;
      heights.push(y - z * grade);
    }
    const settled = heights.slice(Math.round(2 / dt));
    return { swing: Math.max(...settled) - Math.min(...settled), clamped };
  };

  it('berlari menuruni lereng bergelombang: kamera tetap tenang & tidak pernah menyentuh tanah', () => {
    for (const grade of [0.2, 0.45, 0.7, 0.9])
      for (const dt of [1 / 60, 1 / 30]) {
        const { swing, clamped } = walk(grade, dt);
        expect(swing, `lereng ${String(grade)}`).toBeLessThan(0.12);
        expect(clamped).toBe(0);
      }
  });

  it('dari tanah datar masuk turunan: kamera naik halus tanpa sentakan & tanpa menyentuh tanah', () => {
    const dt = 1 / 60;
    const ground = (_x: number, z: number) => Math.min(0, z + 8) * 0.8 + bumps(z) * 0.5;
    let aim = { value: ground(0, 0), speed: 0 };
    let camera: ReturnType<typeof stepHeight> | null = null;
    const heights: number[] = [];
    for (let z = 0; z > -30; z -= dt * PLAYER.runSpeed) {
      aim = stepSpring(aim, ground(0, z), low.aimTime, dt);
      const from = { x: 0, y: aim.value + low.lift, z };
      camera = stepHeight(camera, from.y + back.y, slopeRise(from, back, low.along, low.clearance, ground), low.riseTime, low.snap, dt);
      const y = camera.height;
      expect(y, `z ${z.toFixed(1)}`).toBeGreaterThan(ground(0, z + back.z) + low.safety);
      heights.push(y);
    }
    const speeds = heights.slice(1).map((y, i) => (y - (heights[i] ?? y)) / dt);
    const jolts = speeds.slice(1).map((v, i) => Math.abs(v - (speeds[i] ?? v)));
    expect(Math.max(...jolts)).toBeLessThan(0.35);
  });

  it('di tanah datar kamera tidak dinaikkan; tanah tinggi di belakang menaikkannya secukupnya', () => {
    const from = { x: 0, y: low.lift, z: 0 };
    expect(slopeRise(from, back, low.along, low.clearance, () => 0)).toBe(0);
    const wall = slopeRise(from, back, low.along, low.clearance, (_x, z) => (z > 4 ? 3 : 0));
    expect(from.y + back.y + wall).toBeGreaterThanOrEqual(3 + low.clearance);
  });

  it('pegas sampai ke tujuan tanpa melewati jauh dan tidak bergantung pada laju bingkai', () => {
    const run = (dt: number) => {
      let s = { value: 0, speed: 0 };
      let top = 0;
      for (let t = 0; t < 1 - 1e-9; t += dt) {
        s = stepSpring(s, 1, 0.3, dt);
        top = Math.max(top, s.value);
      }
      return { end: s.value, top };
    };
    expect(run(1 / 60).end).toBeGreaterThan(0.95);
    expect(run(1 / 60).top).toBeLessThan(1.01);
    expect(run(1 / 30).end).toBeCloseTo(run(1 / 120).end, 1);
  });
});
