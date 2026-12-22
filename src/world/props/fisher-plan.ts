import { FISHER_STALL } from '../../config/world.ts';
import type { Footprint } from './tenda-plan.ts';

export function fisherBlocks(): Footprint[] {
  const { shack, posts, post, gear, display } = FISHER_STALL;
  const xs = display.xs;
  const half = display.crate.length / 2;
  const [x0, x1] = [Math.min(...xs) - half, Math.max(...xs) + half];
  return [
    { x: (shack.x0 + shack.x1) / 2, z: (shack.z0 + shack.z1) / 2, w: shack.x1 - shack.x0, d: shack.z1 - shack.z0 },
    ...posts.map(([x, z]) => ({ x, z, w: post, d: post })),
    { x: gear.at[0], z: gear.at[1], w: 0.9, d: 0.5 },
    { x: (x0 + x1) / 2, z: display.z, w: x1 - x0, d: 0.45 },
  ];
}

export function turnPoint(x: number, z: number, deg: number, local: readonly [number, number]): [number, number] {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return [x + local[0] * c - local[1] * s, z + local[0] * s + local[1] * c];
}
