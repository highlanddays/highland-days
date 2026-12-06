import { modelFile } from '../../src/config/models.ts';
import { sizesFor, type MapKind } from '../textures/mips.ts';

export type ModelTextureKind = 'color' | 'normal' | 'data';

export function textureKind(slots: readonly string[], colorSpace: 'srgb' | null): ModelTextureKind {
  if (slots.includes('normalTexture')) return 'normal';
  return colorSpace === 'srgb' ? 'color' : 'data';
}

export const MIP_KIND: Record<ModelTextureKind, MapKind> = { color: 'albedo', normal: 'normal', data: 'orm' };

export const isPow2Square = (width: number, height: number): boolean => width === height && width > 0 && (width & (width - 1)) === 0;

export function modelSizes(largestTexture: number, tiers: readonly number[]): (number | null)[] {
  if (largestTexture === 0) return [null];
  const sizes = sizesFor(largestTexture, tiers);
  return sizes.length > 1 ? sizes : [null];
}

export const outputName = (stem: string, size: number | null): string => (size === null ? `${stem}.glb` : modelFile(stem, size));
