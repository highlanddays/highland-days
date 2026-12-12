import { BENCH, GRAPHICS, TIERS, type FpsCap, type Tier } from '../config/graphics';
import { lowerTier } from './bench';

export interface DeviceInfo {
  coarse: boolean;
  memoryGb?: number;
  cores?: number;
  bench?: Tier;
}

export const isTier = (value: unknown): value is Tier => typeof value === 'string' && (TIERS as readonly string[]).includes(value);

export function autoTier(d: DeviceInfo): Tier {
  const weak =
    (d.memoryGb !== undefined && d.memoryGb < GRAPHICS.auto.lowMemoryGb) || (d.cores !== undefined && d.cores < GRAPHICS.auto.lowCores);
  if (weak) return 'low';
  const base = d.coarse ? 'balanced' : 'high';
  return d.bench ? lowerTier(base, d.bench) : base;
}

export function fpsTarget(cap: FpsCap, d: DeviceInfo): number {
  if (cap !== 'auto') return cap;
  if (autoTier(d) === 'low') return BENCH.weakFps;
  return d.coarse ? GRAPHICS.pacing.touchFps : GRAPHICS.pacing.desktopFps;
}

export function chooseTier(param: string | null, stored: string | null, device: DeviceInfo): { tier: Tier; forced: boolean } {
  if (isTier(param)) return { tier: param, forced: true };
  if (isTier(stored)) return { tier: stored, forced: true };
  return { tier: autoTier(device), forced: false };
}

export function chooseFx(param: string | null, steady: boolean): boolean {
  if (param === 'on') return true;
  if (param === 'off') return false;
  return !steady;
}
