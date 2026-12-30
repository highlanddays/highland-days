import { describe, expect, it } from 'vitest';
import { ENERGY, TIME } from '../../config/balance';
import { EventBus, type GameEvent } from '../events';
import { createLogger } from '../logger';
import { createInitialState } from '../state';
import { CommandDispatcher, HANDLERS, type Command } from './index';

const silent = createLogger('test', { sink: () => undefined });
const msAt = (dayIndex: number, hour: number, minute = 0) =>
  TIME.epochMs + (dayIndex * TIME.minutesPerDay + hour * 60 + minute) * TIME.msPerGameMinute;

function setup() {
  const bus = new EventBus(silent);
  const events: GameEvent[] = [];
  bus.onAny((e) => events.push(e));
  const dispatcher = new CommandDispatcher(
    createInitialState({ householdId: 'hh', seed: 1, createdAt: '2026-12-10T00:00:00.000Z' }),
    bus,
    HANDLERS,
    silent,
  );
  return { dispatcher, events, needs: () => dispatcher.getState().players.A.needs };
}

describe('Command pemain: energi & tidur (P2-04b)', () => {
  it('settleNeeds pertama hanya mencatat waktu, berikutnya menguras energi semua pemain', () => {
    const { dispatcher, needs } = setup();
    dispatcher.dispatch({ type: 'player/settleNeeds', nowMs: msAt(3, 10) });
    expect(needs()).toEqual({ energy: ENERGY.max, sleeping: false, soaking: false, settledMinute: 3 * 1440 + 600 });
    dispatcher.dispatch({ type: 'player/settleNeeds', nowMs: msAt(3, 10, 30) });
    expect(needs().energy).toBeCloseTo(ENERGY.max - ENERGY.drainPerHour / 2);
    expect(dispatcher.getState().players.B.needs.energy).toBeCloseTo(ENERGY.max - ENERGY.drainPerHour / 2);
  });
  it('tidur & bangun memancarkan player/sleepChanged sekali; waktu tetap berjalan', () => {
    const { dispatcher, events, needs } = setup();
    const clockBefore = dispatcher.getState().world.clock;
    for (let m = 0; m <= 330; m += 30) dispatcher.dispatch({ type: 'player/settleNeeds', nowMs: msAt(3, 0, m) });
    const tired = needs().energy;
    expect(tired).toBeCloseTo(ENERGY.max - ENERGY.drainPerHour * ENERGY.lateFactor * 5.5);
    expect(dispatcher.dispatch({ type: 'player/sleep', by: 'A', nowMs: msAt(3, 5, 30) }).ok).toBe(true);
    expect(dispatcher.dispatch({ type: 'player/sleep', by: 'A', nowMs: msAt(3, 5, 30) }).ok).toBe(true);
    dispatcher.dispatch({ type: 'player/settleNeeds', nowMs: msAt(3, 5, 50) });
    expect(needs().energy).toBeCloseTo(tired + ENERGY.sleepPerHour / 3);
    dispatcher.dispatch({ type: 'player/wake', by: 'A', nowMs: msAt(3, 6) });
    expect(needs().sleeping).toBe(false);
    expect(needs().energy).toBeCloseTo(tired + ENERGY.sleepPerHour / 2);
    expect(dispatcher.getState().world.clock).toBe(clockBefore);
    expect(events).toEqual([
      { type: 'player/sleepChanged', by: 'A', sleeping: true },
      { type: 'player/sleepChanged', by: 'A', sleeping: false },
    ]);
  });
  it('berendam memulihkan energi selama di air panas & memancarkan player/soakChanged sekali (P1B-37b2b2b2b1)', () => {
    const { dispatcher, events, needs } = setup();
    for (let m = 0; m <= 240; m += 30) dispatcher.dispatch({ type: 'player/settleNeeds', nowMs: msAt(3, 8, m) });
    const tired = needs().energy;
    expect(tired).toBeLessThan(ENERGY.max - 10);
    for (let k = 0; k < 2; k++) dispatcher.dispatch({ type: 'player/soak', by: 'A', nowMs: msAt(3, 12), soaking: true });
    expect(needs().soaking).toBe(true);
    expect(dispatcher.getState().players.B.needs.soaking).toBe(false);
    dispatcher.dispatch({ type: 'player/soak', by: 'A', nowMs: msAt(3, 12, 20), soaking: false });
    expect(needs().energy).toBeCloseTo(tired + ENERGY.soakPerHour / 3);
    dispatcher.dispatch({ type: 'player/settleNeeds', nowMs: msAt(3, 12, 50) });
    expect(needs().energy).toBeCloseTo(tired + ENERGY.soakPerHour / 3 - ENERGY.drainPerHour / 2);
    expect(events).toEqual([
      { type: 'player/soakChanged', by: 'A', soaking: true },
      { type: 'player/soakChanged', by: 'A', soaking: false },
    ]);
  });
  it('input tidak sah ditolak tanpa mengubah state', () => {
    const { dispatcher } = setup();
    const before = dispatcher.getState();
    const bad: Command[] = [
      { type: 'player/sleep', by: 'C' as 'A', nowMs: msAt(3, 1) },
      { type: 'player/wake', by: 'A', nowMs: Number.NaN },
      { type: 'player/soak', by: 'A', nowMs: msAt(3, 1), soaking: 'ya' as unknown as boolean },
      { type: 'player/settleNeeds', nowMs: Number.POSITIVE_INFINITY },
    ];
    for (const cmd of bad) expect(dispatcher.dispatch(cmd)).toMatchObject({ ok: false, reason: 'error.invalidCommand' });
    expect(dispatcher.getState()).toBe(before);
  });
});
