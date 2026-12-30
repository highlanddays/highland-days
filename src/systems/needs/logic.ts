import { ENERGY, TIME } from '../../config/balance';
import type { Needs } from '../../core/state';

export type EnergyRules = typeof ENERGY;

const mod = (n: number, m: number) => ((n % m) + m) % m;

export const isLateNight = (minuteOfDay: number, rules: EnergyRules = ENERGY): boolean =>
  mod(minuteOfDay, TIME.minutesPerDay) < rules.lateUntilMinute;

export function lateMinutes(from: number, to: number, rules: EnergyRules = ENERGY): number {
  let total = 0;
  let day = Math.floor(from / TIME.minutesPerDay) * TIME.minutesPerDay;
  while (day < to) {
    total += Math.max(0, Math.min(to, day + rules.lateUntilMinute) - Math.max(from, day));
    day += TIME.minutesPerDay;
  }
  return total;
}

export function energyAfter(needs: Needs, nowMinute: number, rules: EnergyRules = ENERGY): number {
  const from = needs.settledMinute;
  if (from === null || nowMinute <= from || nowMinute - from > rules.maxSettleMinutes) return needs.energy;
  const span = nowMinute - from;
  const gain = needs.sleeping ? rules.sleepPerHour : needs.soaking ? rules.soakPerHour : 0;
  const delta = gain
    ? (gain * span) / 60
    : -(rules.drainPerHour * (span + (rules.lateFactor - 1) * lateMinutes(from, nowMinute, rules))) / 60;
  return Math.min(rules.max, Math.max(0, needs.energy + delta));
}

export const settleNeeds = (needs: Needs, nowMinute: number, rules: EnergyRules = ENERGY): Needs => ({
  ...needs,
  energy: energyAfter(needs, nowMinute, rules),
  settledMinute: needs.settledMinute === null ? nowMinute : Math.max(needs.settledMinute, nowMinute),
});

export const isSleepy = (needs: Pick<Needs, 'energy' | 'sleeping'>, minuteOfDay: number, rules: EnergyRules = ENERGY): boolean =>
  !needs.sleeping && (isLateNight(minuteOfDay, rules) || needs.energy < rules.sleepyBelow);

export const walkFactor = (energy: number, rules: EnergyRules = ENERGY): number => (energy <= 0 ? rules.exhaustedWalk : 1);
