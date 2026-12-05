export const TEXTURE_MAPS = ['albedo', 'normal', 'orm'] as const;
export type TextureMap = (typeof TEXTURE_MAPS)[number];
export type TextureSet = Record<TextureMap, string>;

export const textureFile = (base: string, size: number): string => `${base}-${String(size)}.ktx2`;

export const TEXTURE_BUDGET = {
  gpuMb: { low: 96, balanced: 192, high: 384 },
  bytesPerPixel: { etc1s: 1, uastc: 1 },
} as const;
