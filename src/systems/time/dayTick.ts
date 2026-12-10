import type { Draft } from 'immer';
import { DAY_TICK, TIME } from '../../config/balance';
import type { GameEvent } from '../../core/events';
import type { GameState } from '../../core/state';
import { forecastFor } from '../weather/logic';
import { timeFromMinutes, type GameTime } from './logic';

export const DAY_TICK_STEPS = ['shipping', 'crops', 'animals', 'installments', 'weather', 'npcSchedule', 'saveWorld'] as const;
export type DayTickStep = (typeof DAY_TICK_STEPS)[number];

export type DayTickHandler = (draft: Draft<GameState>, day: GameTime) => GameEvent[];
export type DayTickHandlers = Record<DayTickStep, DayTickHandler>;

const idle: DayTickHandler = () => [];

export const DAY_TICK_HANDLERS: DayTickHandlers = {
  shipping: idle,
  crops: idle,
  animals: idle,
  installments: idle,
  weather: (draft, day) => {
    draft.world.weather = forecastFor(draft.world.seed, day, dayStartTime(day.dayIndex + 1));
    return [];
  },
  npcSchedule: idle,
  saveWorld: idle,
};

export interface DayTickPlan {
  days: number[];
  skipped: number;
}

export function planDayTicks(last: number | null, today: number, max: number = DAY_TICK.maxCatchUpDays): DayTickPlan {
  if (last === null || today <= last) return { days: [], skipped: 0 };
  const first = Math.max(last + 1, today - max + 1);
  return { days: Array.from({ length: today - first + 1 }, (_, i) => first + i), skipped: first - last - 1 };
}

export const dayStartTime = (dayIndex: number): GameTime => timeFromMinutes(dayIndex * TIME.minutesPerDay + TIME.dayStartMinute);

export function runDayTicks(draft: Draft<GameState>, days: readonly number[], handlers: DayTickHandlers = DAY_TICK_HANDLERS): GameEvent[] {
  const events: GameEvent[] = [];
  for (const dayIndex of days) {
    const day = dayStartTime(dayIndex);
    for (const step of DAY_TICK_STEPS) events.push(...handlers[step](draft, day));
  }
  return events;
}
