import { describe, expect, it } from 'vitest';
import { ENERGY, TIME } from '../../config/balance';
import { GameRuntime } from '../../core/runtime';
import { WorldClock, sameClock, type ClockTimers } from './runtime';

const at = (minutes: number) => TIME.epochMs + minutes * TIME.msPerGameMinute;

function fakeTimers() {
  const queue: { at: number; run: () => void }[] = [];
  let now = 0;
  const timers: ClockTimers = {
    setTimeout: (run, ms) => {
      const job = { at: now + ms, run };
      queue.push(job);
      return job;
    },
    clearTimeout: (handle) => {
      queue.splice(queue.indexOf(handle as (typeof queue)[number]), 1);
    },
  };
  const advance = (ms: number) => {
    now += ms;
    for (let job = queue.find((j) => j.at <= now); job; job = queue.find((j) => j.at <= now)) {
      queue.splice(queue.indexOf(job), 1);
      job.run();
    }
  };
  return { timers, advance, pending: () => queue.length, clock: () => now };
}

describe('penggerak jam dunia (P2-02, P2-04a)', () => {
  it('menyinkronkan state saat mulai lalu tiap 10 menit game, hari berganti memancarkan event & menjalankan Day Tick', () => {
    const runtime = GameRuntime.create({ householdId: 'h', seed: 1, createdAt: '2026-01-01T00:00:00.000Z' });
    const fake = fakeTimers();
    const start = at(TIME.minutesPerDay * 2 + 5 * 60 + 41);
    const clock = new WorldClock(runtime, fake.timers, () => start + fake.clock());
    const days: number[] = [];
    runtime.bus.on('world/dayStarted', (e) => days.push(e.day));
    const ticked: number[][] = [];
    runtime.bus.on('world/dayTicked', (e) => ticked.push(e.days));
    clock.start();
    expect(runtime.getState().world.clock).toMatchObject({ day: 2, minute: 5 * 60 + 41 });
    fake.advance(9 * TIME.msPerGameMinute + 1);
    expect(runtime.getState().world.clock).toMatchObject({ day: 2, minute: 5 * 60 + 50 });
    fake.advance(10 * TIME.msPerGameMinute);
    expect(runtime.getState().world.clock).toMatchObject({ day: 3, minute: 6 * 60 });
    expect(days).toEqual([3]);
    expect(ticked).toEqual([[2]]);
    expect(runtime.getState().world.lastTickDay).toBe(2);
    expect(runtime.getState().players.A.needs.settledMinute).toBe(TIME.minutesPerDay * 2 + 6 * 60);
    expect(runtime.getState().players.A.needs.energy).toBeCloseTo(ENERGY.max - (ENERGY.drainPerHour * ENERGY.lateFactor * 19) / 60);
    expect(fake.pending()).toBe(1);
    clock.stop();
    expect(fake.pending()).toBe(0);
  });

  it('beku untuk tes: jam tetap di waktu yang diminta', () => {
    const runtime = GameRuntime.create({ householdId: 'h', seed: 1, createdAt: '2026-01-01T00:00:00.000Z' });
    const fake = fakeTimers();
    const clock = new WorldClock(runtime, fake.timers, () => fake.clock());
    clock.freeze(at(TIME.minutesPerDay * 40 + 18 * 60 + 30));
    fake.advance(60_000);
    clock.sync();
    expect(runtime.getState().world.clock).toEqual({ day: 13, season: 'summer', year: 1, minute: 18 * 60 + 30 });
    expect(sameClock(null, runtime.getState().world.clock)).toBe(false);
    expect(sameClock({ ...runtime.getState().world.clock }, runtime.getState().world.clock)).toBe(true);
  });
});
