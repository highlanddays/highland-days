import { FAR_VIEW } from '../../config/world';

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

const LOOK = FAR_VIEW.look;

const nth = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length] as T;

const scaled = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

const jitter = (seed: number, i: number): number => {
  const s = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

function flatNormal(a: P, b: P, c: P): P {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function face(m: ShapeMesh, a: P, b: P, c: P, color: Rgb): void {
  const n = flatNormal(a, b, c);
  for (const p of [a, b, c]) {
    m.positions.push(...p);
    m.normals.push(...n);
    m.colors.push(...color);
  }
}

interface V {
  p: P;
  n: P;
  c: Rgb;
}

function smoothFace(m: ShapeMesh, a: V, b: V, c: V): void {
  for (const v of [a, b, c]) {
    m.positions.push(...v.p);
    m.normals.push(...v.n);
    m.colors.push(...v.c);
  }
}

const quad = (m: ShapeMesh, a: P, b: P, c: P, d: P, color: Rgb) => {
  face(m, a, b, c, color);
  face(m, a, c, d, color);
};

type At = (lx: number, y: number, lz: number) => P;

function house(m: ShapeMesh, s: Shape, at: At): void {
  const hw = s.w / 2;
  const hd = s.d / 2;
  const wall = s.h * s.eave;
  const ring = (y: number, k = 1): P[] => [at(-hw * k, y, -hd * k), at(hw * k, y, -hd * k), at(hw * k, y, hd * k), at(-hw * k, y, hd * k)];
  const lo = ring(0);
  const hi = ring(wall);
  const base = scaled(s.body, LOOK.plinthShade);
  for (let i = 0; i < 4; i++) {
    const [a, b, c, d] = [nth(lo, i + 1), nth(lo, i), nth(hi, i), nth(hi, i + 1)];
    const n = flatNormal(a, b, c);
    smoothFace(m, { p: a, n, c: base }, { p: b, n, c: base }, { p: c, n, c: s.body });
    smoothFace(m, { p: a, n, c: base }, { p: c, n, c: s.body }, { p: d, n, c: s.body });
  }
  const sides: [number, number, number, number][] = [
    [-hw, -hd, hw, -hd],
    [hw, -hd, hw, hd],
    [hw, hd, -hw, hd],
    [-hw, hd, -hw, -hd],
  ];
  const floors = Math.max(1, Math.round(wall / LOOK.storey));
  const storey = wall / floors;
  const glass = LOOK.glass;
  for (const [x0, z0, x1, z1] of sides) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const count = Math.min(LOOK.window.most, Math.floor(len / LOOK.window.gap));
    if (count < 1) continue;
    const nx = (z1 - z0) / len;
    const nz = -(x1 - x0) / len;
    const out = LOOK.window.out;
    for (let f = 0; f < floors; f++) {
      const y0 = f * storey + storey * LOOK.window.sill;
      const y1 = y0 + storey * LOOK.window.tall;
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const half = LOOK.window.wide / 2 / len;
        const pa = (q: number): [number, number] => [x0 + (x1 - x0) * q + nx * out, z0 + (z1 - z0) * q + nz * out];
        const [ax, az] = pa(t - half);
        const [bx, bz] = pa(t + half);
        quad(m, at(bx, y0, bz), at(ax, y0, az), at(ax, y1, az), at(bx, y1, bz), glass);
      }
    }
  }
  const eave = ring(wall, LOOK.overhang);
  const rise = s.h - wall;
  const along = s.w >= s.d;
  const ridge = Math.max(0, (along ? s.w - s.d : s.d - s.w) / 2) * LOOK.overhang;
  const r0 = along ? at(-ridge, wall + rise, 0) : at(0, wall + rise, -ridge);
  const r1 = along ? at(ridge, wall + rise, 0) : at(0, wall + rise, ridge);
  const [e0, e1, e2, e3] = [nth(eave, 0), nth(eave, 1), nth(eave, 2), nth(eave, 3)];
  const roof = s.top;
  const dark = scaled(s.top, LOOK.roofShade);
  if (along) {
    quad(m, e1, e0, r0, r1, roof);
    quad(m, e3, e2, r1, r0, dark);
    face(m, e0, e3, r0, dark);
    face(m, e2, e1, r1, roof);
  } else {
    quad(m, e2, e1, r0, r1, roof);
    quad(m, e0, e3, r1, r0, dark);
    face(m, e1, e0, r0, dark);
    face(m, e3, e2, r1, roof);
  }
  quad(m, e0, e1, e2, e3, scaled(s.top, LOOK.soffit));
}

function trunk(m: ShapeMesh, s: Shape, at: At, top: number): void {
  const sides = LOOK.trunkSides;
  const r = Math.max(0.12, (s.w / 2) * 0.12);
  const ring = (y: number) =>
    Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2;
      return at(Math.cos(a) * r, y, Math.sin(a) * r);
    });
  const lo = ring(0);
  const hi = ring(top);
  for (let i = 0; i < sides; i++) quad(m, nth(lo, i + 1), nth(lo, i), nth(hi, i), nth(hi, i + 1), s.body);
}

function crown(m: ShapeMesh, s: Shape, at: At, cy: number, rx: number, ry: number, seed: number): void {
  const { sides, rings, lumpy, under } = LOOK.crown;
  const rows: V[][] = [];
  for (let j = 0; j <= rings; j++) {
    const lat = -Math.PI / 2 + (j / rings) * Math.PI;
    const row: V[] = [];
    for (let i = 0; i < sides; i++) {
      const lon = (i / sides) * Math.PI * 2 + (j % 2) * (Math.PI / sides);
      const k = j === 0 || j === rings ? 1 : 1 + (jitter(seed, j * sides + i) - 0.5) * 2 * lumpy;
      const nx = Math.cos(lat) * Math.cos(lon);
      const ny = Math.sin(lat);
      const nz = Math.cos(lat) * Math.sin(lon);
      const shade = under + (1 - under) * (0.5 + 0.5 * ny);
      const p = at(nx * rx * k, cy + ny * ry * k, nz * rx * k);
      const len = Math.hypot(nx / rx, ny / ry, nz / rx) || 1;
      const o = at(nx / rx / len, ny / ry / len, nz / rx / len);
      const c = at(0, 0, 0);
      const n: P = [o[0] - c[0], o[1] - c[1], o[2] - c[2]];
      const nl = Math.hypot(...n) || 1;
      row.push({ p, n: [n[0] / nl, n[1] / nl, n[2] / nl], c: scaled(s.top, shade) });
    }
    rows.push(row);
  }
  for (let j = 0; j < rings; j++) {
    const a = rows[j] ?? [];
    const b = rows[j + 1] ?? [];
    for (let i = 0; i < sides; i++) {
      const a0 = nth(a, i);
      const a1 = nth(a, i + 1);
      const b0 = nth(b, i);
      const b1 = nth(b, i + 1);
      if (j > 0) smoothFace(m, a0, b0, a1);
      if (j + 1 < rings) smoothFace(m, a1, b0, b1);
    }
  }
}

function pine(m: ShapeMesh, s: Shape, at: At, base: number, seed: number): void {
  const { tiers, sides, overlap, under } = LOOK.pine;
  const span = (s.h - base) / (tiers - overlap * (tiers - 1));
  for (let t = 0; t < tiers; t++) {
    const y0 = base + t * span * (1 - overlap);
    const r = (s.w / 2) * (1 - t / (tiers + 0.5)) * (0.9 + 0.2 * jitter(seed, t));
    const tip = at(0, y0 + span, 0);
    const ring = Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2 + t * 0.4;
      return at(Math.cos(a) * r, y0, Math.sin(a) * r);
    });
    const low = scaled(s.top, under + ((1 - under) * t) / tiers);
    for (let i = 0; i < sides; i++) {
      face(m, nth(ring, i + 1), nth(ring, i), tip, s.top);
      face(m, nth(ring, i), nth(ring, i + 1), at(0, y0, 0), low);
    }
  }
}

export function addShape(m: ShapeMesh, s: Shape): void {
  const cos = Math.cos(s.turn);
  const sin = Math.sin(s.turn);
  const at: At = (lx, y, lz) => [s.x + lx * cos + lz * sin, s.y + y, s.z - lx * sin + lz * cos];
  if (s.kind === 'house') {
    house(m, s, at);
    return;
  }
  const seed = s.x * 0.37 + s.z * 0.71;
  if (s.kind === 'cone') {
    const base = s.h * LOOK.pine.trunk;
    trunk(m, s, at, base + 0.2);
    pine(m, s, at, base, seed);
    return;
  }
  const base = s.h * LOOK.crown.trunk;
  trunk(m, s, at, base + (s.h - base) * 0.3);
  const ry = (s.h - base) / 2;
  crown(m, s, at, base + ry, s.w / 2, ry, seed);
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
