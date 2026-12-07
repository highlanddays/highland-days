export const GROUND_LAYERS = [
  'grass',
  'grass_flowers',
  'dirt',
  'path',
  'tilled',
  'sand',
  'water',
  'stone',
  'wood_floor',
  'cliff',
  'asphalt',
  'paving',
  'ceramic',
  'carpet',
] as const;

export type GroundLayer = (typeof GROUND_LAYERS)[number];

export const GROUND = {
  size: 1024,
  worldScale: 3,
  normalScale: 1,
  blendSharpness: 3.5,
  files: { albedo: 'textures/ground/albedo', normal: 'textures/ground/normal', orm: 'textures/ground/orm' },
  macro: {
    scales: [0.09, 0.31],
    dark: [0.86, 0.9, 0.88],
    light: [1.1, 1.08, 0.9],
    detail: { scale: 0.61, turn: 0.6435, noise: 0.23, from: 0.3, to: 0.7 },
  },
  organic: ['grass', 'grass_flowers', 'dirt', 'path', 'sand', 'tilled', 'water'] satisfies GroundLayer[],
} as const;
