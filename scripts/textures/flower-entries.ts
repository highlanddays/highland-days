import type { AtlasEntry } from './flowers.ts';

const periwinkle = { x0: 290, y0: 245, x1: 545, y1: 505 };

export const FLOWER_ENTRIES: AtlasEntry[] = [
  { source: 'periwinkle_plant_diff', rect: periwinkle, cell: 0, recolor: { kind: 'white' } },
  { source: 'dandelion_01_diff', rect: { x0: 590, y0: 15, x1: 815, y1: 245 }, cell: 1 },
  { source: 'periwinkle_plant_diff', rect: periwinkle, cell: 2 },
  { source: 'periwinkle_plant_diff', rect: periwinkle, cell: 3, recolor: { kind: 'hue', hue: 268 } },
  { source: 'flower_gazania_diff', rect: { x0: 15, y0: 670, x1: 358, y1: 1012 }, cell: 4 },
  {
    source: 'flower_gazania_diff',
    rect: { x0: 15, y0: 670, x1: 358, y1: 1012 },
    cell: 7,
    recolor: { kind: 'hue', hue: 356 },
  },
  { source: 'periwinkle_plant_diff', rect: { x0: 145, y0: 225, x1: 262, y1: 428 }, cell: 5 },
  {
    source: 'flower_gazania_diff',
    rect: { x0: 0, y0: 0, x1: 1, y1: 1 },
    strip: { from: [760, 427], to: [400, 210], width: 14 },
    cell: 6,
  },
  {
    source: 'grass_medium_02_diff',
    rect: { x0: 0, y0: 0, x1: 1, y1: 1 },
    strip: { from: [375, 742], to: [410, 270], width: 46, dark: 75 },
    cell: 8,
    gain: 1.1,
  },
  {
    source: 'grass_medium_01_diff',
    rect: { x0: 0, y0: 0, x1: 1, y1: 1 },
    strip: { from: [875, 165], to: [885, 18], width: 64, dark: 95 },
    cell: 9,
    gain: 1.3,
  },
  {
    source: 'anthurium_botany_01_diff',
    rect: { x0: 220, y0: 540, x1: 400, y1: 720 },
    cell: 10,
    disc: { notch: 0.5 },
    gain: 1.35,
  },
  {
    source: 'flower_gazania_diff',
    rect: { x0: 15, y0: 670, x1: 358, y1: 1012 },
    cell: 11,
    recolor: { kind: 'hue', hue: 335, lift: 0.45 },
  },
];
