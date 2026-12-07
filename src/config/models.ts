export const modelFile = (base: string, size: number): string => `${base}-${String(size)}.glb`;

export const MODEL_PIPELINE = {
  source: 'assets-src/models',
  output: 'public/assets/models',
  generated: { dir: 'trees', kinds: ['mango', 'ketapang', 'pine', 'bamboo', 'banana', 'shrub'] as readonly string[] },
  dropTextures: ['characters'],
  simplify: { 'polyhaven/rock_moss_set_01': 0.045, 'polyhaven/rock_07': 0.04 } as Readonly<Record<string, number>>,
  simplifyError: 0.01,
} as const;
