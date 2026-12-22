import { describe, expect, it } from 'vitest';
import { SURF, SWASH, WATER } from '../../config/world';
import type { Heightfield } from '../map/height';
import { fieldDistance, shoreField, surfAmp, surfAt, surfCues, swashAt, swashClock, valueNoise, waveOf, type SurfCue } from './swash';

const beach = (cols: number, rows: number, shoreX: number): Heightfield => {
  const cell = 0.5;
  const data = new Float32Array((cols + 1) * (rows + 1));
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) data[j * (cols + 1) + i] = WATER.surface + (i * cell - shoreX) * 0.1;
  return { cols, rows, cell, data };
};

const series = (x: number, z: number, d: number, from: number, to: number, step = 0.05) => {
  const out: { t: number; level: number; wet: number; film: number; foam: number; rising: boolean }[] = [];
  for (let t = from; t <= to; t += step) out.push({ t, ...swashAt(t, x, z, d) });
  return out;
};

describe('sapuan ombak (P1B-23a)', () => {
  it('jam ombak berputar tetap dan tidak negatif', () => {
    expect(swashClock(0)).toBe(0);
    expect(swashClock(SWASH.wrap * 1000 + 2500)).toBeCloseTo(2.5);
    expect(swashClock(-1000)).toBeCloseTo(SWASH.wrap - 1);
  });

  it('tinggi sapuan berada di rentang jangkauan dan naik-turun', () => {
    const s = series(12, 30, 0, 0, 120);
    const levels = s.map((p) => p.level);
    const top = Math.max(...levels);
    expect(top).toBeGreaterThan(SWASH.reach[0] * 0.6);
    expect(top).toBeLessThanOrEqual(SWASH.reach[1] * SWASH.big.boost + SWASH.wobble);
    expect(Math.min(...levels)).toBeLessThan(top * 0.2);
    expect(levels.every((l) => l >= 0)).toBe(true);
  });

  it('ombak naik cepat lalu surut lebih lambat', () => {
    const w = waveOf(10, 0.5);
    expect(w.peak - w.start).toBeLessThan(w.start + w.length - w.peak);
    const s = series(40, 8, 0, 0, 200);
    const rising = s.filter((p) => p.rising && p.level > 0).length;
    const falling = s.filter((p) => !p.rising && p.level > 0).length;
    expect(rising).toBeGreaterThan(0);
    expect(falling).toBeGreaterThan(rising * 1.5);
  });

  it('lapisan air menutup pasir di bawah garis sapuan dan buih di ujungnya', () => {
    const at = series(5, 5, 0, 0, 60).reduce((a, b) => (b.level > a.level ? b : a));
    const inside = swashAt(at.t, 5, 5, at.level * 0.4);
    const beyond = swashAt(at.t, 5, 5, at.level + 0.6);
    const front = swashAt(at.t, 5, 5, at.level);
    expect(inside.film).toBeGreaterThan(0.95);
    expect(beyond.film).toBe(0);
    expect(front.foam).toBeGreaterThan(inside.foam);
    expect(front.foam).toBeGreaterThan(beyond.foam);
  });

  it('pasir tetap basah setelah air surut lalu mengering perlahan', () => {
    const s = series(20, 20, 0.6, 0, 300);
    const dryFilm = s.filter((p) => p.film === 0 && p.wet > 0.2);
    expect(dryFilm.length).toBeGreaterThan(0);
    const far = series(20, 20, SWASH.reach[1] * SWASH.big.boost + SWASH.wobble + 0.5, 0, 300);
    expect(far.every((p) => p.wet === 0 && p.film === 0)).toBe(true);
  });

  it('tiap titik pantai berbeda waktu sehingga garis air tidak lurus', () => {
    const spread = Array.from({ length: 60 }, (_, t) => {
      const levels = Array.from({ length: 12 }, (_, i) => swashAt(t + 0.5, i * 6, 50, 0).level);
      return Math.max(...levels) - Math.min(...levels);
    });
    expect(spread.filter((d) => d > 0.3).length).toBeGreaterThan(20);
    expect(swashAt(33.3, 6, 50, 0.4)).toEqual(swashAt(33.3, 6, 50, 0.4));
  });

  it('medan jarak pantai bertanda: negatif ke laut, positif ke darat, nol di garis air', () => {
    const hf = beach(80, 10, 5);
    const field = shoreField(hf, (x) => x < 7);
    expect(field).not.toBeNull();
    if (!field) return;
    expect(field.x0).toBe(0);
    expect(fieldDistance(field, 2, 2)).toBeCloseTo(-3, 0);
    expect(fieldDistance(field, 5, 2)).toBeCloseTo(0, 0);
    expect(fieldDistance(field, 0, 2)).toBeLessThan(fieldDistance(field, 2, 2));
    expect(fieldDistance(field, 8, 2)).toBeCloseTo(3, 0);
    expect(fieldDistance(field, 5.5, 2)).toBeCloseTo(0.5, 0);
    expect(fieldDistance(field, 30, 2)).toBeCloseTo(SWASH.field.max, 1);
  });

  it('danau atau sungai bukan laut tidak menghasilkan medan', () => {
    expect(shoreField(beach(20, 10, 5), () => false)).toBeNull();
  });
});

describe('gelombang bergulung pecah berbuih (P1B-23b)', () => {
  const crestOf = (time: number, x: number, z: number) => {
    let best = { s: 0, h: 0 };
    for (let s = 0; s <= SURF.range; s += 0.1) {
      const h = surfAt(time, x, z, s).height;
      if (h > best.h) best = { s, h };
    }
    return best;
  };

  it('tinggi puncak naik mendekati pantai lalu runtuh setelah titik pecah', () => {
    expect(surfAmp(SURF.range)).toBeCloseTo(0, 5);
    expect(surfAmp(SURF.range * 0.6)).toBeLessThan(surfAmp(SURF.breakAt + 0.2));
    expect(surfAmp(SURF.breakAt)).toBeCloseTo(SURF.height.peak, 5);
    expect(surfAmp(0)).toBeCloseTo(SURF.height.bore, 5);
  });

  it('puncak ombak bergerak ke pantai dan tiba tepat saat sapuan dimulai', () => {
    const along = 0.4;
    const w = waveOf(20, along);
    const x = 3;
    const z = 3;
    let found = false;
    for (let t = w.start - 8; t < w.start - 1; t += 0.5) {
      const a = crestOf(t, x, z);
      const b = crestOf(t + 0.5, x, z);
      if (a.h < 0.02 || b.h < 0.02 || a.s < SURF.breakAt) continue;
      expect(b.s).toBeLessThan(a.s);
      found = true;
    }
    expect(found).toBe(true);
  });

  it('buih muncul saat ombak pecah dekat pantai, laut lebih jauh tetap tenang tanpa buih', () => {
    const foams: number[] = [];
    const far: number[] = [];
    for (let t = 0; t < 120; t += 0.1) {
      foams.push(surfAt(t, 9, 9, 0.8).foam);
      far.push(surfAt(t, 9, 9, SURF.range - 1).foam);
      expect(surfAt(t, 9, 9, SURF.range + 0.5).height).toBe(0);
    }
    expect(Math.max(...foams)).toBeGreaterThan(0.5);
    expect(Math.max(...far)).toBe(0);
  });

  it('kemiringan menghadap pantai lebih curam dari punggung ombak', () => {
    const along = 0.5;
    const w = waveOf(30, along);
    for (let t = w.start - 3; t < w.start - 1; t += 0.25) {
      const c = crestOf(t, 7, 7);
      if (c.h < 0.05) continue;
      const front = Math.abs(surfAt(t, 7, 7, c.s - 0.4).slope);
      const back = Math.abs(surfAt(t, 7, 7, c.s + 0.4).slope);
      expect(front).toBeGreaterThan(back);
      return;
    }
    throw new Error('tidak ada puncak ombak');
  });
});

describe('kontinuitas sapuan (P1B-23b)', () => {
  it('basah & tinggi sapuan tidak meloncat saat waktu bergeser sedikit', () => {
    for (let t = 0; t < 200; t += 0.05) {
      const a = swashAt(t, 11, 13, 0.9);
      const b = swashAt(t + 0.001, 11, 13, 0.9);
      expect(Math.abs(a.wet - b.wet)).toBeLessThan(0.02);
      expect(Math.abs(a.level - b.level)).toBeLessThan(0.02);
    }
  });
  it('buih ombak tidak meloncat saat waktu bergeser sedikit', () => {
    for (let t = 0; t < 200; t += 0.05) {
      const a = surfAt(t, 11, 13, 1.2);
      const b = surfAt(t + 0.001, 11, 13, 1.2);
      expect(Math.abs(a.foam - b.foam)).toBeLessThan(0.02);
      expect(Math.abs(a.height - b.height)).toBeLessThan(0.01);
    }
  });
});

describe('jadwal suara ombak (P1B-23c)', () => {
  const lead = { crash: 0.9, hiss: 1.3 };
  const stepped = (x: number, z: number, from: number, to: number, dt: number) => {
    const out: SurfCue[] = [];
    for (let t = from; t < to; t += dt) out.push(...surfCues(t, Math.min(to, t + dt), x, z, lead));
    return out;
  };

  it('dibagi per frame hasilnya sama persis dengan sekali hitung: tiap ombak berbunyi tepat sekali', () => {
    const whole = surfCues(0, 300, 196, 291, lead);
    expect(stepped(196, 291, 0, 300, 1 / 60)).toEqual(whole);
    expect(stepped(196, 291, 0, 300, 0.37)).toEqual(whole);
  });

  it('setiap ombak punya satu deburan lalu satu desis, sejumlah ombak dalam jadwal', () => {
    const cues = surfCues(0, 750, 40, 12, lead);
    const crash = cues.filter((c) => c.kind === 'crash');
    const hiss = cues.filter((c) => c.kind === 'hiss');
    expect(crash.length).toBeGreaterThanOrEqual(95);
    expect(crash.length).toBeLessThanOrEqual(105);
    expect(Math.abs(crash.length - hiss.length)).toBeLessThanOrEqual(1);
    const firstCrash = crash[0]?.at ?? Infinity;
    const firstHiss = hiss.find((h) => h.at > firstCrash)?.at ?? -Infinity;
    expect(firstHiss - firstCrash).toBeGreaterThan(0);
    expect(firstHiss - firstCrash).toBeLessThan(SWASH.period);
  });

  it('puncak deburan jatuh saat ombak pecah, puncak desis saat sapuan di puncak', () => {
    const x = 196;
    const z = 291;
    const shift = valueNoise(x / SWASH.spread, z / SWASH.spread) * SWASH.lag;
    const cues = surfCues(100, 160, x, z, lead);
    for (const c of cues) {
      const local = c.at + lead[c.kind] - shift;
      const k = Math.round((local - (c.kind === 'crash' ? -SURF.breakAt / SURF.speed : 0)) / SWASH.period);
      const near = [k - 1, k, k + 1].map((n) => waveOf(n, valueNoise(x / SWASH.spread, z / SWASH.spread)));
      const target = near.map((w) => (c.kind === 'crash' ? w.start - SURF.breakAt / SURF.speed : w.peak));
      expect(Math.min(...target.map((t) => Math.abs(t - local)))).toBeLessThan(1e-9);
    }
  });

  it('ombak besar berbunyi lebih keras; kekuatan mengikuti jangkauan sapuan', () => {
    const cues = surfCues(0, 3000, 120, 80, lead);
    const mean = (SWASH.reach[0] + SWASH.reach[1]) / 2;
    for (const c of cues) {
      expect(c.strength).toBeGreaterThanOrEqual(SWASH.reach[0] / mean - 1e-9);
      expect(c.strength).toBeLessThanOrEqual((SWASH.reach[1] * SWASH.big.boost) / mean + 1e-9);
    }
    expect(Math.max(...cues.map((c) => c.strength))).toBeGreaterThan(1.3);
  });

  it('lompatan waktu (jeda, teleport, jam berputar) tidak memborong bunyi', () => {
    expect(surfCues(10, 40, 196, 291, lead, 0.5)).toEqual([]);
    expect(surfCues(40, 10, 196, 291, lead)).toEqual([]);
    expect(surfCues(5, 5, 196, 291, lead)).toEqual([]);
  });

  it('titik berbeda di sepanjang pantai mendengar ombak sedikit bergeser, bukan serempak', () => {
    const a = surfCues(0, 60, 0, 0, lead).map((c) => c.at);
    const b = surfCues(0, 60, 23, 11, lead).map((c) => c.at);
    expect(a.length).toBeGreaterThan(0);
    expect(a).not.toEqual(b);
  });
});
