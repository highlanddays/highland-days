export type Rgb = readonly [number, number, number];

export interface Shape {
  kind: 'house' | 'cone' | 'blob';
  x: number;
  z: number;
  y: number;
  w: number;
  d: number;
  h: number;
  turn: number;
  body: Rgb;
  top: Rgb;
  eave: number;
}

export interface ShapeMesh {
  positions: number[];
  normals: number[];
  colors: number[];
}

type P = readonly [number, number, number];

const nth = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length] as T;

function face(m: ShapeMesh, a: P, b: P, c: P, color: Rgb): void {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const len = Math.hypot(nx, ny, nz) || 1;
  for (const p of [a, b, c]) {
    m.positions.push(...p);
    m.normals.push(nx / len, ny / len, nz / len);
    m.colors.push(...color);
  }
}

const quad = (m: ShapeMesh, a: P, b: P, c: P, d: P, color: Rgb) => {
  face(m, a, b, c, color);
  face(m, a, c, d, color);
};

export function addShape(m: ShapeMesh, s: Shape): void {
  const cos = Math.cos(s.turn);
  const sin = Math.sin(s.turn);
  const at = (lx: number, y: number, lz: number): P => [s.x + lx * cos + lz * sin, s.y + y, s.z - lx * sin + lz * cos];
  const hw = s.w / 2;
  const hd = s.d / 2;
  if (s.kind === 'house') {
    const wall = s.h * s.eave;
    const ring = (y: number, k = 1): P[] => [
      at(-hw * k, y, -hd * k),
      at(hw * k, y, -hd * k),
      at(hw * k, y, hd * k),
      at(-hw * k, y, hd * k),
    ];
    const lo = ring(0);
    const hi = ring(wall);
    for (let i = 0; i < 4; i++) {
      quad(m, nth(lo, i + 1), nth(lo, i), nth(hi, i), nth(hi, i + 1), s.body);
    }
    const eave = ring(wall, 1.08);
    const peak = at(0, s.h, 0);
    for (let i = 0; i < 4; i++) face(m, nth(eave, i + 1), nth(eave, i), peak, s.top);
    quad(m, nth(eave, 0), nth(eave, 1), nth(eave, 2), nth(eave, 3), s.top);
    return;
  }
  const sides = 6;
  const base = s.kind === 'cone' ? s.h * 0.2 : s.h * 0.35;
  const ring = (y: number, r: number): P[] =>
    Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2;
      return at(Math.cos(a) * r, y, Math.sin(a) * r);
    });
  const trunk = ring(0, Math.max(0.12, hw * 0.12));
  const neck = ring(base, Math.max(0.12, hw * 0.12));
  for (let i = 0; i < sides; i++) quad(m, nth(trunk, i + 1), nth(trunk, i), nth(neck, i), nth(neck, i + 1), s.body);
  const top = at(0, s.h, 0);
  const bottom = at(0, base, 0);
  const crown = s.kind === 'cone' ? ring(base, hw) : ring(base + (s.h - base) * 0.45, hw);
  for (let i = 0; i < sides; i++) {
    const a = nth(crown, i);
    const b = nth(crown, i + 1);
    face(m, b, a, top, s.top);
    face(m, a, b, bottom, s.top);
  }
}

export function shapesMesh(shapes: readonly Shape[]): ShapeMesh {
  const m: ShapeMesh = { positions: [], normals: [], colors: [] };
  for (const s of shapes) addShape(m, s);
  return m;
}

export function hexRgb(hex: string): Rgb {
  const v = Number.parseInt(hex.replace('#', ''), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
