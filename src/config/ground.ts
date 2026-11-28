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
  size: 512,
  worldScale: 3,
  normalScale: 1,
  blendSharpness: 3.5,
  files: { albedo: 'textures/ground/albedo.webp', normal: 'textures/ground/normal.webp', rough: 'textures/ground/rough.webp' },
  organic: ['grass', 'grass_flowers', 'dirt', 'path', 'sand', 'tilled', 'water'] satisfies GroundLayer[],
} as const;
