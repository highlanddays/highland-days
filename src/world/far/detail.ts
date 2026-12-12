export interface DetailRules {
  terrain: number;
  decor: number;
  cells: number;
}

export interface ChunkDetail {
  show: boolean;
  fine: boolean;
  far: boolean;
}

export const rectGap = (x: number, z: number, x0: number, z0: number, x1: number, z1: number): number =>
  Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

export function chunkDetail(low: boolean, ring: boolean, gap: number, rules: { terrain: number; props: number }): ChunkDetail {
  if (!low) return { show: true, fine: true, far: false };
  if (!ring || gap > Math.max(rules.terrain, rules.props)) return { show: false, fine: false, far: true };
  const fine = gap <= rules.terrain;
  return { show: true, fine, far: !fine };
}

export const within = (low: boolean, x: number, z: number, cx: number, cz: number, radius: number, reach: number): boolean =>
  !low || Math.hypot(cx - x, cz - z) - radius <= reach;
