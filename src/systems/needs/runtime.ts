import type { GameRuntime } from '../../core/runtime';
import type { Needs, PlayerId } from '../../core/state';
import type { EnergyView } from '../../ui/uiState';
import { isSleepy } from './logic';

export interface RestPort {
  energy(): number;
  sleeping(): boolean;
  sleep(): void;
  wake(): void;
  soaking(): boolean;
  soak(on: boolean): void;
}

export const LOCAL_PLAYER: PlayerId = 'A';

export const energyView = (needs: Needs, minuteOfDay: number): EnergyView => ({
  value: Math.round(needs.energy),
  sleeping: needs.sleeping,
  soaking: needs.soaking,
  sleepy: isSleepy(needs, minuteOfDay),
});

export const sameEnergy = (a: EnergyView | null, b: EnergyView): boolean =>
  a !== null && a.value === b.value && a.sleeping === b.sleeping && a.soaking === b.soaking && a.sleepy === b.sleepy;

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
    soaking: () => needs().soaking,
    soak: (soaking) => {
      runtime.dispatch({ type: 'player/soak', by, nowMs: nowMs(), soaking });
    },
  };
}
