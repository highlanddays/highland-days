import { describe, expect, it } from 'vitest';
import { FramePacer, frameStride } from './pacing';

const run = (pacer: FramePacer, hz: number, seconds: number) => {
  let drawn = 0;
  for (let i = 1; i <= hz * seconds; i++) if (pacer.shouldRender((i * 1000) / hz)) drawn++;
  return drawn;
};

describe('pembatas frame layar sentuh (P1B-15)', () => {
  it('layar 120/144/240 Hz digambar tiap beberapa vsync; 60/90 Hz tetap tiap vsync', () => {
    expect(frameStride(1000 / 60, 60)).toBe(1);
    expect(frameStride(1000 / 90, 60)).toBe(1);
    expect(frameStride(1000 / 120, 60)).toBe(2);
    expect(frameStride(1000 / 144, 60)).toBe(2);
    expect(frameStride(1000 / 240, 60)).toBe(4);
    expect(frameStride(1000 / 120, 0)).toBe(1);
    expect(frameStride(0, 60)).toBe(1);
  });

  it('HP 120 Hz: ±60 frame per detik digambar, rata (selang-seling)', () => {
    const pacer = new FramePacer(60);
    expect(run(pacer, 120, 1)).toBeGreaterThan(60);
    const steady = run(pacer, 120, 2);
    expect(steady).toBe(120);
    const pattern = Array.from({ length: 6 }, (_, i) => pacer.shouldRender(2000 + ((i + 241) * 1000) / 120));
    expect(pattern.filter(Boolean)).toHaveLength(3);
    expect(pattern[0]).not.toBe(pattern[1]);
  });

  it('tanpa batas (desktop) atau layar 60 Hz: semua frame digambar; jeda panjang (tab disembunyikan) diabaikan', () => {
    expect(run(new FramePacer(0), 144, 1)).toBe(144);
    expect(run(new FramePacer(60), 60, 2)).toBe(120);
    const pacer = new FramePacer(60);
    run(pacer, 120, 1);
    pacer.shouldRender(60_000);
    expect(pacer.stride).toBe(2);
  });
});
