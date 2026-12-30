import { describe, expect, it } from 'vitest';
import { ENERGY, TIME } from '../../config/balance';
import { GameRuntime } from '../../core/runtime';
import { energyView, restPort, sameEnergy } from './runtime';

describe('jembatan energi ke UI & dunia (P2-04b)', () => {
  it('tampilan energi dibulatkan, Ngantuk saat larut malam', () => {
    expect(energyView({ energy: 41.6, sleeping: false, soaking: false, settledMinute: 0 }, 60)).toEqual({
      value: 42,
      sleeping: false,
      soaking: false,
      sleepy: true,
    });
    expect(energyView({ energy: 80, sleeping: true, soaking: false, settledMinute: 0 }, 60)).toEqual({
      value: 80,
      sleeping: true,
      soaking: false,
      sleepy: false,
    });
    expect(sameEnergy(null, { value: 1, sleeping: false, soaking: false, sleepy: false })).toBe(false);
    expect(
      sameEnergy(
        { value: 1, sleeping: false, soaking: false, sleepy: false },
        { value: 1, sleeping: false, soaking: false, sleepy: false },
      ),
    ).toBe(true);
  });
  it('port istirahat mengirim Command tidur/bangun untuk pemain lokal', () => {
    const runtime = GameRuntime.create({ householdId: 'h', seed: 1, createdAt: '2026-01-01T00:00:00.000Z' });
    const now = TIME.epochMs + 3 * TIME.minutesPerDay * TIME.msPerGameMinute;
    const port = restPort(runtime, () => now);
    expect(port.energy()).toBe(ENERGY.max);
    port.sleep();
    expect(port.sleeping()).toBe(true);
    expect(runtime.getState().players.B.needs.sleeping).toBe(false);
    port.wake();
    expect(port.sleeping()).toBe(false);
    port.soak(true);
    expect(port.soaking()).toBe(true);
    port.soak(false);
    expect(port.soaking()).toBe(false);
  });
});
