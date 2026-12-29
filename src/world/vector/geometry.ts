import { WORLD_VECTOR } from '../../config/world';
import { nearestSegment, segmentGrid, type SegmentGrid } from './segments';

export type Point = readonly [number, number];

const segmentDistance = (px: number, pz: number, a: Point, b: Point): number => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = dx * dx + dz * dz;
  const t = len > 0 ? Math.min(1, Math.max(0, ((px - a[0]) * dx + (pz - a[1]) * dz) / len)) : 0;
  return Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t));
};

export function insidePolygon(points: readonly Point[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, zi] = points[i] ?? [0, 0];
    const [xj, zj] = points[j] ?? [0, 0];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

const edgeGrids = new WeakMap<readonly Point[], SegmentGrid>();

export function edgeDistance(points: readonly Point[], x: number, z: number, closed: boolean, limit = Infinity): number {
  const count = closed ? points.length : points.length - 1;
  const at = (i: number): [Point, Point] | null => {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    return a && b ? [a, b] : null;
  };
  if (closed && count > WORLD_VECTOR.edgeIndex.from) {
    let g = edgeGrids.get(points);
    if (!g) {
      g = segmentGrid(
        count,
        (i) => {
          const [a, b] = at(i) ?? [
            [0, 0],
            [0, 0],
          ];
          return [a[0], a[1], b[0], b[1]];
        },
        WORLD_VECTOR.edgeIndex.cell,
      );
      edgeGrids.set(points, g);
    }
    return nearestSegment(
      g,
      x,
      z,
      (i) => {
        const s = at(i);
        return s ? segmentDistance(x, z, s[0], s[1]) : Infinity;
      },
      limit,
    ).d;
  }
  let best = Infinity;
  for (let i = 0; i < count; i++) {
    const s = at(i);
    if (s) best = Math.min(best, segmentDistance(x, z, s[0], s[1]));
  }
  return Math.min(best, limit);
}

export const signedDistance = (points: readonly Point[], x: number, z: number, limit = Infinity): number =>
  (insidePolygon(points, x, z) ? 1 : -1) * edgeDistance(points, x, z, true, limit);

export const lineDistance = (points: readonly Point[], x: number, z: number): number => edgeDistance(points, x, z, false);

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
