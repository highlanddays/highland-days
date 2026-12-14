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
  'asphalt',
  'paving',
  'curb',
  'water',
  'andesite',
  'bambooCulm',
  'woodFine',
  'fabric',
  'ijuk',
  'ceramic',
  'foliage',
] as const;

export type SurfaceName = (typeof SURFACE_NAMES)[number];

export const SURFACES = {
  size: 1024,
  files: { albedo: 'textures/surfaces/albedo', normal: 'textures/surfaces/normal', orm: 'textures/surfaces/orm' },
  normalScale: 1,
} as const;
