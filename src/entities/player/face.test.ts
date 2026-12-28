import { describe, expect, it } from 'vitest';
import { AVATAR } from '../../config/world';
import {
  BLINK_LENGTH,
  FaceRig,
  MOODS,
  blinkAt,
  blinkStart,
  FACE_FRAGMENT,
  FACE_NORMAL,
  mixLook,
  moodLook,
  mouthMarks,
  readFaceMarks,
  talkAt,
} from './face';

const FACE = AVATAR.face;
const samples = (from: number, to: number, step = 0.01): number[] =>
  Array.from({ length: Math.round((to - from) / step) }, (_, i) => from + i * step);

describe('kedip mata (P1B-08c1)', () => {
  it('mata terbuka sampai kedipan pertama, lalu tertutup penuh sebentar', () => {
    expect(samples(0, FACE.blink.first).every((t) => blinkAt(t) === 0)).toBe(true);
    const start = blinkStart(0);
    expect(blinkAt(start + FACE.blink.close + FACE.blink.hold / 2)).toBe(1);
    expect(blinkAt(start + BLINK_LENGTH + 0.001)).toBeLessThan(1);
  });

  it('jarak antarkedip acak dalam rentang, mata tertutup hanya sebagian kecil waktu', () => {
    const starts = Array.from({ length: 40 }, (_, k) => blinkStart(k));
    const gaps = starts.slice(1).map((s, i) => s - (starts[i] ?? 0));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(FACE.blink.gap[0] - 1e-9);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(FACE.blink.gap[1] + 1e-9);
    expect(new Set(gaps.map((g) => g.toFixed(2))).size).toBeGreaterThan(20);
    const times = samples(0, 120, 0.005);
    const shut = times.filter((t) => blinkAt(t) > 0.5).length / times.length;
    expect(shut).toBeGreaterThan(0.005);
    expect(shut).toBeLessThan(0.08);
  });

  it('nilai kedip selalu 0..1 dan berubah mulus', () => {
    const values = samples(0, 60).map(blinkAt);
    expect(values.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(Math.max(...values.slice(1).map((v, i) => Math.abs(v - (values[i] ?? 0))))).toBeLessThan(0.5);
  });
});

describe('mulut bicara & ekspresi (P1B-08c1)', () => {
  it('gerak mulut bicara naik-turun per suku kata dengan tinggi beragam', () => {
    const values = samples(0, 4).map(talkAt);
    expect(values.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(Math.max(...values)).toBeGreaterThan(0.7);
    expect(values.filter((v) => v < 0.05).length).toBeGreaterThan(10);
  });

  it('setiap ekspresi punya bentuk wajah sendiri dari config', () => {
    for (const mood of MOODS) expect(moodLook(mood)).toEqual(FACE.moods[mood]);
    expect(moodLook('smile').close).toBe(1);
    expect(moodLook('smile').curve).toBeGreaterThan(0);
    expect(moodLook('sad').smile).toBeLessThan(0);
    expect(moodLook('surprised').open).toBeGreaterThan(moodLook('smile').open);
    const half = mixLook(moodLook('neutral'), moodLook('smile'), 0.5);
    expect(half.close).toBeCloseTo(0.5);
  });

  it('ganti ekspresi berbaur halus, bukan langsung melompat', () => {
    const rig = new FaceRig();
    rig.advance(0.5);
    rig.set('surprised', false);
    rig.advance(FACE.blend / 2);
    const mid = rig.look().open;
    expect(mid).toBeGreaterThan(0.1);
    expect(mid).toBeLessThan(0.9);
    rig.advance(FACE.blend);
    expect(rig.look().open).toBe(1);
    expect(rig.state).toEqual({ mood: 'surprised', talking: false });
  });

  it('bicara membuka-tutup mulut walau wajah netral; reset mengembalikan mata terbuka', () => {
    const rig = new FaceRig();
    rig.set('neutral', true);
    const opens = samples(0, 1, 0.02).map(() => {
      rig.advance(0.02);
      return rig.look();
    });
    expect(opens.every((l) => l.mouth === 1)).toBe(true);
    expect(Math.max(...opens.map((l) => l.open))).toBeGreaterThan(0.3);
    expect(Math.min(...opens.map((l) => l.open))).toBeLessThan(0.05);
    rig.set('neutral', false);
    expect(rig.look().mouth).toBe(0);
    rig.advance(blinkStart(0) + FACE.blink.close + FACE.blink.hold / 2 - rig.clock);
    expect(rig.look().close).toBe(1);
    rig.reset();
    expect(rig.look().close).toBe(0);
  });

  it('senyum menutup mata melengkung, kedip tidak membuka mata', () => {
    const rig = new FaceRig();
    rig.set('smile', false);
    rig.advance(FACE.blend + blinkStart(0));
    expect(rig.look().close).toBe(1);
    expect(rig.look().curve).toBeGreaterThan(0);
  });

  it('shader wajah memakai seragam mata, kelopak & mulut', () => {
    const glsl = FACE_FRAGMENT;
    for (const name of ['faceEyes', 'faceLids', 'faceLips', 'faceMouth', 'faceSkin']) expect(glsl).toContain(name);
  });
});

describe('jam wajah NPC (P1B-08d1)', () => {
  it('rig bisa mulai dari jam lain dan reset kembali ke jam itu', () => {
    const rig = new FaceRig(7.5);
    expect(rig.clock).toBe(7.5);
    rig.advance(2);
    rig.reset();
    expect(rig.clock).toBe(7.5);
    expect(new FaceRig().clock).toBe(0);
  });
});

describe('tanda wajah per model warga (P1B-08d3c1)', () => {
  const face = { eyes: [-0.06, 0.83, 0.06, 0.83], eye: [0.03, 0.03], mouth: [0, 0.79], lips: [0.02, 0.01], front: -0.07, skin: '#fad4b2' };
  it('tanda wajah lengkap dari extras GLB terbaca', () => {
    expect(readFaceMarks({ face })).toEqual(face);
  });
  it('tanda wajah rusak atau tidak ada → null (memakai tanda bawaan tubuh)', () => {
    expect(readFaceMarks(undefined)).toBeNull();
    expect(readFaceMarks({})).toBeNull();
    expect(readFaceMarks({ face: { ...face, eyes: [0, 1] } })).toBeNull();
    expect(readFaceMarks({ face: { ...face, skin: 'merah' } })).toBeNull();
    expect(readFaceMarks({ face: { ...face, mouth: [0, Number.NaN] } })).toBeNull();
  });
});

describe('mulut asli dari gambar model (P1B-08d3c2)', () => {
  const face = { eyes: [-0.06, 0.83, 0.06, 0.83], eye: [0.03, 0.03], mouth: [0, 0.79], lips: [0.02, 0.01], front: -0.07, skin: '#a5795d' };
  it('painted terbaca hanya bila true, nilai lain diabaikan', () => {
    expect(readFaceMarks({ face: { ...face, painted: true } })?.painted).toBe(true);
    expect(readFaceMarks({ face: { ...face, painted: 'ya' } })).not.toHaveProperty('painted');
    expect(readFaceMarks({ face })).not.toHaveProperty('painted');
  });
  it('mulut asli ditandai tinggi bibir negatif, shader tidak menggambar mulut di atasnya', () => {
    const marks = readFaceMarks({ face });
    expect(marks).not.toBeNull();
    if (!marks) return;
    expect(mouthMarks(marks)).toEqual([0, 0.79, 0.02, 0.01]);
    expect(mouthMarks({ ...marks, painted: true })).toEqual([0, 0.79, 0.02, -0.01]);
    expect(FACE_FRAGMENT).toContain('faceMouth.w > 0.0');
    expect(FACE_FRAGMENT).toContain('abs(faceMouth.zw)');
  });
});

describe('wajah warga tanpa cacat (P1B-08d3c3a)', () => {
  it('kelopak & gigi lukisan dibuat tidak mengilap (kubah mata licin tidak memantulkan langit)', () => {
    expect(FACE_NORMAL).toContain('#define FACE_MATTE 0.9');
    expect(FACE_NORMAL).toContain('roughnessFactor = mix(roughnessFactor, FACE_MATTE, max(faceCover, faceMatte))');
    expect(FACE_FRAGMENT).toContain('if (faceMouth.w < 0.0) {');
    expect(FACE_FRAGMENT).toContain('faceMatte = zone * smoothstep(1.1, 1.3, glow);');
    expect(FACE_NORMAL).toContain('normalize(vFaceFront) * faceDirection');
  });
  it('kelopak tertutup menutupi garis tepi mata lukisan di samping & bawah, memudar lembut, alis tidak ikut tertutup', () => {
    expect(FACE_FRAGMENT).toContain('#define FACE_RIM 1.6');
    expect(FACE_FRAGMENT).toContain(
      'faceLids.x * step(1.0, r) * (1.0 - smoothstep(1.15, FACE_RIM, r)) * (1.0 - smoothstep(0.2, 0.7, n.y - 0.6 * abs(n.x)))',
    );
  });
});
