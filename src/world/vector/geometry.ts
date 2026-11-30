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

export function edgeDistance(points: readonly Point[], x: number, z: number, closed: boolean): number {
  let best = Infinity;
  const count = closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a && b) best = Math.min(best, segmentDistance(x, z, a, b));
  }
  return best;
}

export const signedDistance = (points: readonly Point[], x: number, z: number): number =>
  (insidePolygon(points, x, z) ? 1 : -1) * edgeDistance(points, x, z, true);

export const lineDistance = (points: readonly Point[], x: number, z: number): number => edgeDistance(points, x, z, false);

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
