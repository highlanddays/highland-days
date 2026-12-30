import { ASSET_LOOK, ROCK_FOOT } from '../../config/world.ts';
import { propSeed } from '../map/hash.ts';
import { pickIndex, varied } from './pick.ts';

export interface RockBlock {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const shapedSeed = (seed: number, shape?: unknown): number =>
  typeof shape === 'number' ? (shape + seed * 0.999) / ROCK_FOOT.shape.length : seed;

export function rockBlock(x: number, z: number, scale = 1, shape?: number): RockBlock {
  const seed = shapedSeed(propSeed(x, z), shape);
  const [sx, sz] = ROCK_FOOT.shape[pickIndex(ROCK_FOOT.shape.length, seed)] ?? [1, 1];
  const half = (ASSET_LOOK.size.rock * scale * varied(seed, ASSET_LOOK.jitter) * ROCK_FOOT.ground) / 2;
  const turn = seed * Math.PI * 2;
  const a = sx * half;
  const b = sz * half;
  const hx = Math.hypot(a * Math.cos(turn), b * Math.sin(turn));
  const hz = Math.hypot(a * Math.sin(turn), b * Math.cos(turn));
  return { x: x - hx, y: z - hz, w: hx * 2, h: hz * 2 };
}
