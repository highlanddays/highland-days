import { describe, expect, it } from 'vitest';
import { PerfRecorder, percentileOf, perfRequested } from './perf';

const rules = { frames: 10, jankMs: 50, percentile: 0.95 };

describe('pengukur performa (P1B-22a)', () => {
  it('?fps=1 membuka panel, nilai lain tidak', () => {
    expect(perfRequested('?fps=1')).toBe(true);
    expect(perfRequested('?fps=0')).toBe(false);
    expect(perfRequested('?debug=1')).toBe(false);
    expect(perfRequested('')).toBe(false);
  });

  it('persentil dari data terurut', () => {
    const data = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentileOf(data, 10, 0.95)).toBe(10);
    expect(percentileOf(data, 10, 0.5)).toBe(5);
    expect(percentileOf(data, 0, 0.95)).toBe(0);
  });

  it('FPS, ms rata-rata, p95 & kerja dihitung dari jendela frame terakhir', () => {
    const p = new PerfRecorder(rules);
    for (let i = 0; i < 9; i++) p.push(16, 4);
    p.push(40, 10);
    const r = p.read();
    expect(r.ms).toBeCloseTo(18.4, 5);
    expect(r.fps).toBe(54);
    expect(r.p95).toBe(40);
    expect(r.work).toBeCloseTo(4.6, 5);
    expect(r.frames).toBe(10);
    expect(r.janks).toBe(0);
  });

  it('jendela bergulir: frame lama terbuang, hitungan total tetap', () => {
    const p = new PerfRecorder(rules);
    for (let i = 0; i < 10; i++) p.push(100, 1);
    for (let i = 0; i < 10; i++) p.push(20, 1);
    const r = p.read();
    expect(r.ms).toBe(20);
    expect(r.frames).toBe(20);
    expect(r.janks).toBe(10);
    expect(r.worst).toBe(100);
  });

  it('sentakan diberi penyebab dari tanda pada frame sebelumnya (kerja frame itu memperlambat frame berikutnya)', () => {
    const p = new PerfRecorder(rules);
    p.mark('area');
    p.push(16, 30);
    p.push(80, 2);
    expect(p.read().last).toBe('area');
    p.mark('shader', 3);
    p.push(16, 2);
    p.push(70, 2);
    expect(p.read().last).toBe('shader');
    p.push(16, 2);
    p.push(90, 2);
    const r = p.read();
    expect(r.last).toBe('other');
    expect(r.causes).toEqual({ area: 1, shader: 1, other: 1 });
    expect(r.events).toEqual({ area: 1, shader: 3 });
    expect(r.janks).toBe(3);
  });

  it('area lebih dulu dari shader bila keduanya terjadi; tanda tidak bocor ke frame berikutnya', () => {
    const p = new PerfRecorder(rules);
    p.mark('shader');
    p.mark('area');
    p.push(16, 1);
    p.push(60, 1);
    p.push(60, 1);
    expect(p.read().causes).toEqual({ area: 1, shader: 0, other: 1 });
  });

  it('frame tanpa jeda (awal/bangun dari tidur) tidak dihitung; restart membuang tanda lama', () => {
    const p = new PerfRecorder(rules);
    p.push(0, 5);
    expect(p.read()).toMatchObject({ frames: 0, fps: 0, ms: 0, p95: 0 });
    p.mark('area');
    p.push(16, 1);
    p.restart();
    p.push(200, 1);
    expect(p.read().last).toBe('other');
  });

  it('reset (selesai masuk area) membuang jendela & hitungan sentakan, total kejadian tetap', () => {
    const p = new PerfRecorder(rules);
    p.mark('shader', 2);
    p.push(16, 1);
    p.push(4000, 1);
    p.reset();
    expect(p.read()).toMatchObject({
      frames: 0,
      janks: 0,
      worst: 0,
      last: null,
      causes: { area: 0, shader: 0, other: 0 },
      events: { shader: 2 },
    });
    p.push(16, 1);
    expect(p.read()).toMatchObject({ frames: 1, ms: 16 });
  });

  it('tanda 0 diabaikan', () => {
    const p = new PerfRecorder(rules);
    p.mark('shader', 0);
    p.push(16, 1);
    p.push(60, 1);
    expect(p.read()).toMatchObject({ last: 'other', events: { area: 0, shader: 0 } });
  });
});
