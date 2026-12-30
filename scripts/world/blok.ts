import { BLOK, KAWASAN } from '../../src/config/world.ts';
import type { Anchor } from './site.ts';

export type BlokId = keyof typeof BLOK;
export type Rect = readonly [number, number, number, number];

export const BLOK_IDS = Object.keys(BLOK) as BlokId[];

export const within = (rects: readonly Rect[], x: number, z: number): boolean =>
  rects.some(([rx, rz, w, h]) => x >= rx && x < rx + w && z >= rz && z < rz + h);

export const blokOf = (x: number, z: number): BlokId => BLOK_IDS.find((id) => within(BLOK[id].rects, x, z)) ?? 'kota';

export const anchorIn = (id: BlokId, kawasan: keyof typeof KAWASAN): Anchor => ({
  x: KAWASAN[kawasan].x - BLOK[id].dx,
  z: KAWASAN[kawasan].z - BLOK[id].dz,
});
