import { describe, expect, it } from 'vitest';
import { GRAPHICS } from '../config/graphics';
import { ReliefGovernor, reliefLadder } from './relief';

const rules = { ...GRAPHICS.relief, window: 1, stable: 3, bounce: 10, maxStable: 12 };

const feed = (g: ReliefGovernor, fps: number, seconds: number, target = 60) => {
  const moves: number[] = [];
  for (let t = 0; t < seconds * fps; t++) {
    const before = g.level;
    if (g.push(1 / fps, target)) moves.push(g.level - before);
  }
  return moves;
};

describe('tangga penyelamat kualitas', () => {
  it('Tinggi: SSAO mati dulu, lalu resolusi, bayangan, hiasan jauh; tekstur, model & lampu tetap', () => {
    const base = GRAPHICS.tiers.high;
    const ladder = reliefLadder(base);
    expect(ladder.map((s) => [s.profile.fx.ssao, s.scale, s.profile.shadowMap, s.profile.grassFar])).toEqual([
      ['full', 1, 2048, 1],
      ['off', 1, 2048, 1],
      ['off', 0.9, 2048, 1],
      ['off', 0.8, 2048, 1],
      ['off', 0.8, 1024, 1],
      ['off', 0.8, 1024, 0.6],
      ['off', 0.7, 1024, 0.6],
    ]);
    for (const step of ladder) {
      expect(step.profile.texture).toBe(base.texture);
      expect(step.profile.lamps).toBe(base.lamps);
      expect(step.profile.grass).toBe(base.grass);
      expect(step.profile.terrainRock).toBe(base.terrainRock);
      expect(step.profile.fx.water).toBe(base.fx.water);
    }
  });

  it('langkah tanpa efek di tingkat itu dilewati (Rendah tanpa SSAO & bayangan)', () => {
    const ladder = reliefLadder(GRAPHICS.tiers.low);
    expect(ladder.map((s) => [s.scale, s.profile.grass, s.profile.grassFar])).toEqual([
      [1, 0.4, 1],
      [0.9, 0.4, 1],
      [0.8, 0.4, 1],
      [0.8, 0.4, 0.6],
      [0.7, 0.4, 0.6],
    ]);
  });
});

describe('pengatur penyelamat', () => {
  it('FPS rendah menurunkan satu langkah tiap jendela, jendela sesudah perubahan dilewati, berhenti di batas', () => {
    const g = new ReliefGovernor(3, rules);
    expect(feed(g, 30, 1.05)).toEqual([1]);
    expect(feed(g, 30, 1)).toEqual([]);
    feed(g, 30, 20);
    expect(g.level).toBe(3);
  });

  it('FPS stabil di target menaikkan kembali setelah waktu tunggu; FPS cukup tapi belum stabil tidak mengubah apa pun', () => {
    const g = new ReliefGovernor(3, rules);
    feed(g, 30, 4.2);
    expect(g.level).toBe(2);
    feed(g, 52, 6);
    expect(g.level).toBe(2);
    feed(g, 60, 4.5);
    expect(g.level).toBe(1);
    feed(g, 60, 10);
    expect(g.level).toBe(0);
  });

  it('naik lalu langsung turun lagi menggandakan waktu tunggu (tidak naik-turun terus)', () => {
    const g = new ReliefGovernor(3, rules);
    feed(g, 30, 2.2);
    expect(g.level).toBe(1);
    feed(g, 60, 4.5);
    expect(g.level).toBe(0);
    feed(g, 30, 2.2);
    expect(g.level).toBe(1);
    feed(g, 60, 4.5);
    expect(g.level).toBe(1);
    feed(g, 60, 4);
    expect(g.level).toBe(0);
  });

  it('target 30 FPS: 30 dianggap stabil; tanpa batas memakai patokan 60', () => {
    const capped = new ReliefGovernor(3, rules);
    feed(capped, 30, 10, 30);
    expect(capped.level).toBe(0);
    const free = new ReliefGovernor(3, rules);
    feed(free, 40, 2.2, 0);
    expect(free.level).toBe(1);
  });
});
