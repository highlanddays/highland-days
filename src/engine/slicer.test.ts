import { describe, expect, it } from 'vitest';
import { FrameSlicer, drain, type Steps } from './slicer';

function fakeClock() {
  let t = 0;
  const timers: { at: number; run: () => void }[] = [];
  return {
    clock: {
      now: () => t,
      later: (run: () => void, ms: number) => {
        timers.push({ at: t + ms, run });
        return timers.length;
      },
    },
    spend: (ms: number) => {
      t += ms;
    },
    elapse: (ms: number) => {
      t += ms;
      for (const timer of timers.splice(0).sort((a, b) => a.at - b.at))
        if (timer.at <= t) timer.run();
        else timers.push(timer);
    },
  };
}

function* work(cost: (ms: number) => void, parts: number, each: number, log: string[], name: string): Steps<string> {
  for (let i = 0; i < parts; i++) {
    cost(each);
    log.push(`${name}${String(i)}`);
    yield;
  }
  return name;
}

describe('FrameSlicer', () => {
  it('drain menjalankan semua langkah sekaligus dan mengembalikan hasil akhir', () => {
    const log: string[] = [];
    expect(drain(work(() => undefined, 3, 0, log, 'a'))).toBe('a');
    expect(log).toEqual(['a0', 'a1', 'a2']);
  });

  it('setiap frame hanya mengerjakan langkah sampai jatah waktunya habis, berurutan per pekerjaan', async () => {
    const c = fakeClock();
    const slicer = new FrameSlicer(c.clock, { budgetMs: 4, idleMs: 100 });
    const log: string[] = [];
    const a = slicer.add(work(c.spend, 3, 2, log, 'a'));
    const b = slicer.add(work(c.spend, 2, 3, log, 'b'));
    slicer.run();
    expect(log).toEqual(['a0', 'a1']);
    slicer.run();
    expect(log).toEqual(['a0', 'a1', 'a2', 'b0']);
    slicer.run();
    slicer.run();
    expect(slicer.pending).toBe(0);
    await expect(a).resolves.toBe('a');
    await expect(b).resolves.toBe('b');
    expect(slicer.stats()).toMatchObject({ jobs: 2, done: 2, longest: 3, pending: 0, rushed: 0 });
  });

  it('langkah yang lebih lama dari jatah tetap jalan satu per frame supaya tidak macet', () => {
    const c = fakeClock();
    const slicer = new FrameSlicer(c.clock, { budgetMs: 4, idleMs: 100 });
    const log: string[] = [];
    void slicer.add(work(c.spend, 3, 9, log, 'a'));
    slicer.run();
    expect(log).toEqual(['a0']);
    slicer.run();
    expect(log).toEqual(['a0', 'a1']);
  });

  it('tanpa frame berjalan (tab tersembunyi/mesin berhenti), timer cadangan tetap menyelesaikan pekerjaan', async () => {
    const c = fakeClock();
    const slicer = new FrameSlicer(c.clock, { budgetMs: 4, idleMs: 50 });
    const log: string[] = [];
    const a = slicer.add(work(c.spend, 4, 1, log, 'a'));
    for (let i = 0; i < 3 && slicer.pending > 0; i++) c.elapse(50);
    expect(slicer.pending).toBe(0);
    await expect(a).resolves.toBe('a');
  });

  it('timer cadangan diam selama frame berjalan', () => {
    const c = fakeClock();
    const slicer = new FrameSlicer(c.clock, { budgetMs: 1, idleMs: 50 });
    const log: string[] = [];
    void slicer.add(work(c.spend, 5, 1, log, 'a'));
    slicer.run();
    c.elapse(50);
    expect(log).toEqual(['a0']);
  });

  it('error di satu langkah menolak pekerjaan itu saja, pekerjaan lain lanjut', async () => {
    const c = fakeClock();
    const slicer = new FrameSlicer(c.clock, { budgetMs: 10, idleMs: 100 });
    function* broken(): Steps<number> {
      yield;
      throw new Error('rusak');
    }
    const bad = slicer.add(broken());
    const good = slicer.add(work(c.spend, 1, 1, [], 'ok'));
    slicer.flush();
    await expect(bad).rejects.toThrow('rusak');
    await expect(good).resolves.toBe('ok');
    expect(slicer.stats().rushed).toBe(1);
    slicer.flush();
    expect(slicer.stats().rushed).toBe(1);
    slicer.resetStats();
    expect(slicer.stats()).toEqual({ jobs: 0, steps: 0, done: 0, longest: 0, pending: 0, rushed: 0 });
  });
});
