import { describe, expect, it } from 'vitest';
import { PerfRecorder, frameGap, jankCause, jankThreshold, percentileOf, perfRequested } from './perf';

const rules = { frames: 10, jankMs: 50, jankFrames: 3, percentile: 0.95, tail: 0.99, gpuShare: 0.5 };
const none = { area: 0, shader: 0, chunk: 0, upload: 0, gpu: 0, other: 0 };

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
    p.push(16, 60);
    p.push(90, 2);
    const r = p.read();
    expect(r.last).toBe('other');
    expect(r.causes).toEqual({ ...none, area: 1, shader: 1, other: 1 });
    expect(r.events).toEqual({ area: 1, shader: 3, chunk: 0, upload: 0 });
    expect(r.janks).toBe(3);
  });

  it('area lebih dulu dari shader bila keduanya terjadi; tanda tidak bocor ke frame berikutnya', () => {
    const p = new PerfRecorder(rules);
    p.mark('shader');
    p.mark('area');
    p.push(16, 1);
    p.push(60, 1);
    p.push(60, 1);
    expect(p.read().causes).toEqual({ ...none, area: 1, gpu: 1 });
  });

  it('frame tanpa jeda (awal/bangun dari tidur) tidak dihitung; restart membuang tanda lama', () => {
    const p = new PerfRecorder(rules);
    p.push(0, 5);
    expect(p.read()).toMatchObject({ frames: 0, fps: 0, ms: 0, p95: 0 });
    p.mark('area');
    p.push(16, 1);
    p.restart();
    p.push(200, 1);
    expect(p.read().last).toBe('gpu');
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
      causes: none,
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
    expect(p.read()).toMatchObject({ last: 'gpu', events: { area: 0, shader: 0 } });
  });

  it('ambang sentakan = 3 frame target FPS, minimal 50 ms (60 FPS → 50 ms, 30 FPS → 100 ms)', () => {
    expect(jankThreshold(60, rules)).toBe(50);
    expect(jankThreshold(30, rules)).toBe(100);
    expect(jankThreshold(120, rules)).toBe(50);
    expect(jankThreshold(0, rules)).toBe(50);
    const p = new PerfRecorder(rules);
    p.setTarget(30);
    p.push(16, 1);
    p.push(80, 60);
    expect(p.read()).toMatchObject({ janks: 0, jankMs: 100 });
    p.push(120, 1);
    expect(p.read()).toMatchObject({ janks: 1, last: 'other' });
    expect(p.threshold).toBe(100);
  });

  it('penyebab: area > shader > bangun potongan > unggah; tanpa tanda, kerja CPU kecil berarti GPU/peramban', () => {
    const marks = { area: false, shader: false, chunk: true, upload: true };
    expect(jankCause(marks, 40, 80, 0.5)).toBe('chunk');
    expect(jankCause({ ...marks, chunk: false }, 40, 80, 0.5)).toBe('upload');
    expect(jankCause({ ...marks, shader: true }, 40, 80, 0.5)).toBe('shader');
    const clear = { area: false, shader: false, chunk: false, upload: false };
    expect(jankCause(clear, 10, 80, 0.5)).toBe('gpu');
    expect(jankCause(clear, 40, 80, 0.5)).toBe('other');
    const p = new PerfRecorder(rules);
    p.mark('upload', 3);
    p.push(16, 5);
    p.push(70, 5);
    p.mark('chunk');
    p.push(16, 5);
    p.push(70, 5);
    expect(p.read()).toMatchObject({ causes: { ...none, upload: 1, chunk: 1 }, events: { upload: 3, chunk: 1 } });
  });

  it('p99 dari jendela frame', () => {
    const p = new PerfRecorder({ ...rules, frames: 100 });
    for (let i = 0; i < 98; i++) p.push(16, 1);
    p.push(40, 1);
    p.push(90, 1);
    expect(p.read()).toMatchObject({ p95: 16, p99: 40 });
  });

  it('jeda frame: frame pertama setelah mulai ulang tidak dihitung, termasuk callback rAF bercap waktu sebelum mulai ulang', () => {
    expect(frameGap(1016, 1000, 0)).toEqual({ gap: 16, last: 1016 });
    expect(frameGap(1016, 0, 0)).toEqual({ gap: 0, last: 1016 });
    expect(frameGap(1100, 1000, 2300)).toEqual({ gap: 0, last: 0 });
    expect(frameGap(2316, 0, 2300)).toEqual({ gap: 0, last: 2316 });
    expect(frameGap(2332, 2316, 2300)).toEqual({ gap: 16, last: 2332 });
  });
});
