import type { Point } from './lib.ts';

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function segmentDistance(x: number, z: number, a: readonly number[], b: readonly number[]): number {
  const [ax = 0, az = 0] = a;
  const [bx = 0, bz = 0] = b;
  const dx = bx - ax;
  const dz = bz - az;
  const len = dx * dx + dz * dz;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len));
  return Math.hypot(x - (ax + t * dx), z - (az + t * dz));
}

export function lineDistance(x: number, z: number, points: readonly (readonly number[])[]): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) best = Math.min(best, segmentDistance(x, z, points[i - 1] ?? [], points[i] ?? []));
  return best;
}

export function insidePolygon(x: number, z: number, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i] ?? [0, 0];
    const [xj, zj] = poly[j] ?? [0, 0];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export class Keepout {
  private readonly lines: { points: readonly (readonly number[])[]; pad: number }[] = [];
  private readonly circles: { x: number; z: number; r: number }[] = [];
  private readonly boxes: { x0: number; z0: number; x1: number; z1: number }[] = [];
  private readonly land: { poly: readonly Point[]; inset: number } | null;

  constructor(land: readonly Point[] | null = null, inset = 0) {
    this.land = land ? { poly: land, inset } : null;
  }

  line(points: readonly (readonly number[])[], pad: number): this {
    this.lines.push({ points, pad });
    return this;
  }

  circle(x: number, z: number, r: number): this {
    this.circles.push({ x, z, r });
    return this;
  }

  box(x: number, z: number, w: number, h: number, pad = 0): this {
    this.boxes.push({ x0: x - pad, z0: z - pad, x1: x + w + pad, z1: z + h + pad });
    return this;
  }

  free(x: number, z: number, r = 0): boolean {
    if (
      this.land &&
      (!insidePolygon(x, z, this.land.poly) || lineDistance(x, z, [...this.land.poly, this.land.poly[0] ?? [0, 0]]) < this.land.inset + r)
    )
      return false;
    for (const b of this.boxes) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) return false;
    for (const c of this.circles) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return false;
    for (const l of this.lines) if (lineDistance(x, z, l.points) < l.pad + r) return false;
    return true;
  }

  take(x: number, z: number, r: number): boolean {
    if (!this.free(x, z, r)) return false;
    this.circle(x, z, r);
    return true;
  }
}

export function scatter(rand: () => number, count: number, sample: (rand: () => number) => Point, accept: (p: Point) => boolean): Point[] {
  const out: Point[] = [];
  for (let tries = 0; out.length < count && tries < count * 30; tries++) {
    const p = sample(rand);
    if (accept(p)) out.push(p);
  }
  return out;
}

export const inDisc =
  (x: number, z: number, rx: number, rz = rx) =>
  (rand: () => number): Point => {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand());
    return [x + Math.cos(a) * rx * d, z + Math.sin(a) * rz * d];
  };
