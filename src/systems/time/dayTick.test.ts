import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { DAY_TICK, TIME } from '../../config/balance';
import type { GameEvent } from '../../core/events';
import { createInitialState } from '../../core/state';
import {
  DAY_TICK_HANDLERS,
  DAY_TICK_STEPS,
  dayStartTime,
  planDayTicks,
  runDayTicks,
  type DayTickHandler,
  type DayTickHandlers,
  type DayTickStep,
} from './dayTick';
import { forecastFor } from '../weather/logic';
import { gameTimeAt } from './logic';

const state = () => createInitialState({ householdId: 'h', seed: 1, createdAt: '2026-01-01T00:00:00.000Z' });

describe('Day Tick berurutan (docs/11 §3)', () => {
  it('urutan langkah sesuai docs: kirim → tanaman → ternak → cicilan → cuaca → jadwal NPC → simpan', () => {
    expect(DAY_TICK_STEPS).toEqual(['shipping', 'crops', 'animals', 'installments', 'weather', 'npcSchedule', 'saveWorld']);
    expect(Object.keys(DAY_TICK_HANDLERS).sort()).toEqual([...DAY_TICK_STEPS].sort());
  });

  it('hari baru dijalankan satu per satu dari hari setelah yang terakhir', () => {
    expect(planDayTicks(10, 13)).toEqual({ days: [11, 12, 13], skipped: 0 });
    expect(planDayTicks(10, 11)).toEqual({ days: [11], skipped: 0 });
  });

  it('kejar hari terlewat maks. 7 hari terakhir, sisanya diringkas', () => {
    expect(DAY_TICK.maxCatchUpDays).toBe(7);
    expect(planDayTicks(0, 30)).toEqual({ days: [24, 25, 26, 27, 28, 29, 30], skipped: 23 });
    expect(planDayTicks(0, 7)).toEqual({ days: [1, 2, 3, 4, 5, 6, 7], skipped: 0 });
    expect(planDayTicks(0, 8, 3)).toEqual({ days: [6, 7, 8], skipped: 5 });
  });

  it('tidak dobel & tidak mundur; dunia baru tidak menjalankan hari lama', () => {
    expect(planDayTicks(12, 12)).toEqual({ days: [], skipped: 0 });
    expect(planDayTicks(12, 5)).toEqual({ days: [], skipped: 0 });
    expect(planDayTicks(null, 40)).toEqual({ days: [], skipped: 0 });
  });

  it('tiap hari menjalankan semua langkah berurutan dengan tanggal hari itu (06:00)', () => {
    const calls: string[] = [];
    const record =
      (step: DayTickStep): DayTickHandler =>
      (_draft, day) => {
        calls.push(`${String(day.dayIndex)}:${step}:${day.weekday}`);
        return step === 'installments' && day.weekday === 'monday' ? [{ type: 'ui/toast', key: 'prompt.sleep' }] : [];
      };
    const handlers: DayTickHandlers = {
      shipping: record('shipping'),
      crops: record('crops'),
      animals: record('animals'),
      installments: record('installments'),
      weather: record('weather'),
      npcSchedule: record('npcSchedule'),
      saveWorld: record('saveWorld'),
    };
    let events: GameEvent[] = [];
    produce(state(), (draft) => {
      events = runDayTicks(draft, [6, 7], handlers);
    });
    expect(calls).toEqual([...DAY_TICK_STEPS.map((s) => `6:${s}:sunday`), ...DAY_TICK_STEPS.map((s) => `7:${s}:monday`)]);
    expect(events).toHaveLength(1);
  });

  it('tanggal hari Day Tick = pukul 06:00 hari itu di jam bersama', () => {
    const day = dayStartTime(30);
    expect([day.dayIndex, day.hour, day.minute, day.day, day.season]).toEqual([30, 6, 0, 3, 'summer']);
    expect(gameTimeAt(TIME.epochMs + (30 * TIME.minutesPerDay + TIME.dayStartMinute) * TIME.msPerGameMinute)).toEqual(day);
  });

  it('langkah bawaan: hanya cuaca yang mengisi state (P2-05), langkah lain menunggu sistemnya', () => {
    const before = state();
    const after = produce(before, (draft) => {
      expect(runDayTicks(draft, [1, 2, 3])).toEqual([]);
    });
    expect(after.world.weather).toEqual(forecastFor(before.world.seed, dayStartTime(3), dayStartTime(4)));
    expect({ ...after, world: { ...after.world, weather: null } }).toEqual(before);
  });
});
