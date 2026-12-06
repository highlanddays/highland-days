export const modelFile = (base: string, size: number): string => `${base}-${String(size)}.glb`;

export const MODEL_PIPELINE = {
  source: 'assets-src/models',
  output: 'public/assets/models',
  dropTextures: ['characters'],
} as const;
