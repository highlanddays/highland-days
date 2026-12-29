import { GRID_OVERLAY } from '../../config/world';
import type { Direction } from '../../entities/player/logic';
import { bridgeAt, elevation, isBlocked, ledgeAt, tileIndex, type AreaData } from '../map/logic';
import { farmAt, wetTile } from '../map/tiles';

export const HELD_KINDS = ['tool', 'seed', 'decor'] as const;
export type HeldKind = (typeof HELD_KINDS)[number];

export interface Tile {
  x: number;
  y: number;
}

const STEP: Record<Direction, [number, number]> = {
  s: [0, 1],
  sw: [-1, 1],
  w: [-1, 0],
  nw: [-1, -1],
  n: [0, -1],
  ne: [1, -1],
  e: [1, 0],
  se: [1, 1],
};

export function targetTile(x: number, y: number, facing: Direction): Tile {
  const [dx, dy] = STEP[facing];
  const len = Math.hypot(dx, dy);
  return { x: Math.floor(x + (dx / len) * GRID_OVERLAY.reach), y: Math.floor(y + (dy / len) * GRID_OVERLAY.reach) };
}

const inMap = (area: AreaData, t: Tile) => t.x >= 0 && t.y >= 0 && t.x < area.width && t.y < area.height;

export function groundTile(area: AreaData, t: Tile): boolean {
  if (!inMap(area, t)) return false;
  const cx = t.x + 0.5;
  const cy = t.y + 0.5;
  return !wetTile(area.terrain, tileIndex(area, t.x, t.y)) && !bridgeAt(area, cx, cy) && ledgeAt(area, cx, cy) === 0;
}

export function tileFlat(area: AreaData, t: Tile): boolean {
  const h = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
    [0.5, 0.5],
  ].map(([dx = 0, dy = 0]) => elevation(area, t.x + dx, t.y + dy));
  return Math.max(...h) - Math.min(...h) <= GRID_OVERLAY.flat;
}

export function usable(area: AreaData, t: Tile, kind: HeldKind): boolean {
  if (!groundTile(area, t) || isBlocked(area, t.x + 0.5, t.y + 0.5)) return false;
  if (kind === 'seed') return farmAt(area.farmable, tileIndex(area, t.x, t.y));
  if (kind === 'decor') return tileFlat(area, t);
  return true;
}
