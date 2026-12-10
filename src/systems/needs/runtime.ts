import type { GameRuntime } from '../../core/runtime';
import type { Needs, PlayerId } from '../../core/state';
import type { EnergyView } from '../../ui/uiState';
import { isSleepy } from './logic';

export interface RestPort {
  energy(): number;
  sleeping(): boolean;
  sleep(): void;
  wake(): void;
}

export const LOCAL_PLAYER: PlayerId = 'A';

export const energyView = (needs: Needs, minuteOfDay: number): EnergyView => ({
  value: Math.round(needs.energy),
  sleeping: needs.sleeping,
  sleepy: isSleepy(needs, minuteOfDay),
});

export const sameEnergy = (a: EnergyView | null, b: EnergyView): boolean =>
  a !== null && a.value === b.value && a.sleeping === b.sleeping && a.sleepy === b.sleepy;

export function restPort(runtime: GameRuntime, nowMs: () => number, by: PlayerId = LOCAL_PLAYER): RestPort {
  const needs = () => runtime.getState().players[by].needs;
  return {
    energy: () => needs().energy,
    sleeping: () => needs().sleeping,
    sleep: () => {
      runtime.dispatch({ type: 'player/sleep', by, nowMs: nowMs() });
    },
    wake: () => {
      runtime.dispatch({ type: 'player/wake', by, nowMs: nowMs() });
    },
  };
}
