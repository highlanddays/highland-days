import { describe, expect, it } from 'vitest';
import { BENCH, GRAPHICS } from '../config/graphics';
import { benchTier, lowerTier, median, parseBench, weakGpu } from './bench';
import { autoTier, fpsTarget } from './quality';

const fast = { gpu: 'ANGLE (NVIDIA GeForce GTX 1650)', gpuMs: 0.7, cpuMs: 17 };

describe('tes kecepatan perangkat', () => {
  it('nama GPU lemah dikenali tanpa salah tangkap GPU kuat', () => {
    for (const name of [
      'Mali-G52 MC2',
      'Mali-T830',
      'Adreno (TM) 506',
      'Adreno (TM) 610',
      'PowerVR Rogue GE8320',
      'SwiftShader',
      'Intel(R) HD Graphics 4000',
    ])
      expect(weakGpu(name), name).toBe(true);
    for (const name of [
      'Mali-G77 MC9',
      'Mali-G710',
      'Adreno (TM) 650',
      'Adreno (TM) 618',
      'Apple GPU',
      'NVIDIA GeForce GTX 1650',
      'Intel(R) UHD Graphics 620',
    ])
      expect(weakGpu(name), name).toBe(false);
  });

  it('tingkat dari waktu GPU & CPU: cepat Tinggi, sedang Seimbang, lambat atau GPU lemah Rendah', () => {
    expect(benchTier(fast)).toBe('high');
    expect(benchTier({ ...fast, gpuMs: BENCH.gpuMs.balanced + 1 })).toBe('balanced');
    expect(benchTier({ ...fast, cpuMs: BENCH.cpuMs.balanced + 1 })).toBe('balanced');
    expect(benchTier({ ...fast, gpuMs: BENCH.gpuMs.low + 1 })).toBe('low');
    expect(benchTier({ ...fast, cpuMs: BENCH.cpuMs.low + 1 })).toBe('low');
    expect(benchTier({ ...fast, gpu: 'Mali-G52 MC2' })).toBe('low');
  });

  it('hasil tersimpan dipakai ulang hanya untuk GPU & versi yang sama', () => {
    const saved = JSON.stringify({ ...fast, v: BENCH.version });
    expect(parseBench(saved, fast.gpu)).toEqual({ ...fast, v: BENCH.version });
    expect(parseBench(saved, 'Mali-G77')).toBeNull();
    expect(parseBench(JSON.stringify({ ...fast, v: BENCH.version - 1 }), fast.gpu)).toBeNull();
    expect(parseBench(JSON.stringify({ ...fast, gpuMs: 'cepat', v: BENCH.version }), fast.gpu)).toBeNull();
    expect(parseBench('{rusak', fast.gpu)).toBeNull();
    expect(parseBench('null', fast.gpu)).toBeNull();
    expect(parseBench(null, fast.gpu)).toBeNull();
  });

  it('median & tingkat terendah', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([])).toBe(0);
    expect(lowerTier('high', 'balanced')).toBe('balanced');
    expect(lowerTier('low', 'high')).toBe('low');
  });
});

describe('tingkat otomatis & batas FPS memakai hasil tes', () => {
  it('hasil tes hanya bisa menurunkan tingkat, HP tetap maksimal Seimbang', () => {
    expect(autoTier({ coarse: false, bench: 'balanced' })).toBe('balanced');
    expect(autoTier({ coarse: true, bench: 'high' })).toBe('balanced');
    expect(autoTier({ coarse: true, bench: 'low' })).toBe('low');
  });

  it('otomatis: perangkat lemah 30 FPS, HP 60, PC tanpa batas; pilihan pengguna menang', () => {
    expect(fpsTarget('auto', { coarse: true, bench: 'low' })).toBe(BENCH.weakFps);
    expect(fpsTarget('auto', { coarse: true, memoryGb: 2 })).toBe(BENCH.weakFps);
    expect(fpsTarget('auto', { coarse: true, bench: 'balanced' })).toBe(GRAPHICS.pacing.touchFps);
    expect(fpsTarget('auto', { coarse: false })).toBe(GRAPHICS.pacing.desktopFps);
    expect(fpsTarget(60, { coarse: true, bench: 'low' })).toBe(60);
    expect(fpsTarget(30, { coarse: false })).toBe(30);
  });
});
