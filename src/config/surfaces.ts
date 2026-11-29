export const SURFACE_NAMES = [
  'planks',
  'plaster',
  'plasterWhite',
  'brick',
  'roofTiles',
  'roofGray',
  'zinc',
  'bamboo',
  'stone',
  'rock',
  'soil',
  'grass',
  'asphalt',
  'paving',
  'curb',
  'water',
] as const;

export type SurfaceName = (typeof SURFACE_NAMES)[number];

export const SURFACES = {
  size: 512,
  files: { albedo: 'textures/surfaces/albedo.webp', normal: 'textures/surfaces/normal.webp', rough: 'textures/surfaces/rough.webp' },
  normalScale: 1,
} as const;
