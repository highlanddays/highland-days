import { Color, Vector4 } from 'three';
import type { RegionColors } from './appearance';

export interface RegionInfo {
  regions: readonly string[];
  luma: readonly number[];
}

export const REGION_SLOTS = 16;
export const REGION_STEP = 16;
export const MAX_GAIN = 2.5;

const isRegionInfo = (value: unknown): value is RegionInfo => {
  if (typeof value !== 'object' || value === null) return false;
  const { regions, luma } = value as Partial<RegionInfo>;
  return (
    Array.isArray(regions) &&
    Array.isArray(luma) &&
    regions.length === luma.length &&
    regions.length < REGION_SLOTS &&
    regions.every((r) => typeof r === 'string') &&
    luma.every((l) => typeof l === 'number' && l >= 0)
  );
};

export function readRegionInfo(extras: unknown): RegionInfo | null {
  const value = (extras as { regions?: unknown } | null | undefined)?.regions;
  return isRegionInfo(value) ? value : null;
}

export const emptyTints = (): Vector4[] => Array.from({ length: REGION_SLOTS }, () => new Vector4(0, 0, 0, 0));

export function regionTints(info: RegionInfo, colors: RegionColors, out: Vector4[] = emptyTints()): Vector4[] {
  const color = new Color();
  for (const tint of out) tint.set(0, 0, 0, 0);
  info.regions.forEach((region, i) => {
    const hex = colors[region as keyof RegionColors];
    const luma = info.luma[i] ?? 0;
    const tint = out[i + 1];
    if (!hex || luma <= 0 || !tint) return;
    color.set(hex);
    tint.set(color.r, color.g, color.b, 1 / luma);
  });
  return out;
}

export const REGION_FRAGMENT = `#include <map_fragment>
#ifdef USE_MAP
{
  int regionId = int(texture2D(regionMap, vMapUv).r * ${(255 / REGION_STEP).toFixed(4)} + 0.5);
  vec4 regionTint = regionTints[regionId];
  if (regionTint.w > 0.0) {
    float regionLuma = dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    diffuseColor.rgb = diffuse * regionTint.rgb * min(regionLuma * regionTint.w, ${MAX_GAIN.toFixed(1)});
  }
}
#endif`;
