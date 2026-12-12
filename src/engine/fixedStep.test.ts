import { describe, expect, it } from 'vitest';
import { FixedStepper, PressLatch } from './fixedStep';

describe('langkah waktu tetap', () => {
  it('frame 60 Hz = satu langkah, 30 Hz = dua, 120 Hz = selang-seling, sisa jadi alpha', () => {
    const s = new FixedStepper(1 / 60, 6);
    expect(s.advance(1 / 60)).toBe(1);
    expect(s.alpha).toBeCloseTo(0, 5);
    expect(s.advance(1 / 30)).toBe(2);
    expect(s.advance(1 / 120)).toBe(0);
    expect(s.alpha).toBeCloseTo(0.5, 5);
    expect(s.advance(1 / 120)).toBe(1);
    expect(s.alpha).toBeCloseTo(0, 5);
  });

  it('frame tersendat dibatasi supaya tidak menumpuk langkah, dt nol/negatif diabaikan', () => {
    const s = new FixedStepper(1 / 60, 6);
    expect(s.advance(0.5)).toBe(6);
    expect(s.alpha).toBe(0);
    expect(s.advance(0)).toBe(0);
    expect(s.advance(-1)).toBe(0);
    expect(s.advance(Number.NaN)).toBe(0);
  });

  it('jumlah langkah selalu sama dengan total waktu walau frame naik-turun', () => {
    const s = new FixedStepper(1 / 60, 6);
    let steps = 0;
    const frames = [1 / 30, 1 / 144, 1 / 50, 1 / 90, 1 / 24, 1 / 60, 1 / 75];
    for (let i = 0; i < 700; i++) steps += s.advance(frames[i % frames.length] ?? 0);
    const total = frames.reduce((a, b) => a + b, 0) * 100;
    expect(Math.abs(steps - total * 60)).toBeLessThanOrEqual(1);
  });

  it('tombol sekali tekan disimpan sampai dipakai satu langkah', () => {
    const latch = new PressLatch<'jump' | 'interact'>();
    latch.note('jump', true);
    latch.note('interact', false);
    expect(latch.take('interact')).toBe(false);
    expect(latch.take('jump')).toBe(true);
    expect(latch.take('jump')).toBe(false);
    latch.note('jump', true);
    latch.clear();
    expect(latch.take('jump')).toBe(false);
  });
});
