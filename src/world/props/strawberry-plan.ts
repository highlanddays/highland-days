import { STRAWBERRY_PLOT } from '../../config/world';

export type Point2 = readonly [number, number];

export interface StrawberryPlant {
  x: number;
  z: number;
  seed: number;
}

export interface StrawberryLayout {
  width: number;
  depth: number;
  length: number;
  beds: number[];
  plants: StrawberryPlant[];
}

export interface Extruded {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

type Rules = typeof STRAWBERRY_PLOT;

const fract = (v: number): number => v - Math.floor(v);

export function strawberryLayout(cols: number, rows: number, rules: Rules = STRAWBERRY_PLOT): StrawberryLayout {
  const c = Math.max(1, Math.round(cols));
  const r = Math.max(1, Math.round(rows));
  const width = c * rules.cell;
  const length = width - 2 * rules.bed.end;
  const beds = Array.from({ length: r }, (_, i) => (i - (r - 1) / 2) * rules.cell);
  const count = Math.max(1, Math.floor((length - rules.spacing) / rules.spacing) + 1);
  const plants = beds.flatMap((z, row) =>
    Array.from({ length: count }, (_, i) => ({
      x: (i - (count - 1) / 2) * rules.spacing,
      z: z + ((i + row) % 2 === 0 ? -1 : 1) * rules.stagger,
      seed: fract((row * 31 + i * 17 + 1) * 0.6180339887),
    })),
  );
  return { width, depth: r * rules.cell, length, beds, plants };
}

export function bedProfile(bed: Rules['bed'] = STRAWBERRY_PLOT.bed): Point2[] {
  const b = bed.bottom / 2;
  const t = bed.top / 2;
  const h = bed.height;
  const side = Math.hypot(b - t, h);
  const k = Math.min(1, bed.shoulder / side);
  return [
    [-b, 0],
    [-t - (b - t) * k, h * (1 - k)],
    [-t + bed.shoulder, h],
    [t - bed.shoulder, h],
    [t + (b - t) * k, h * (1 - k)],
    [b, 0],
  ];
}

export function profileNormals(profile: readonly Point2[]): Point2[] {
  const segment = (i: number): Point2 => {
    const [z0, y0] = profile[i] ?? [0, 0];
    const [z1, y1] = profile[i + 1] ?? [0, 0];
    const len = Math.hypot(z1 - z0, y1 - y0) || 1;
    return [-(y1 - y0) / len, (z1 - z0) / len];
  };
  return profile.map((_, i) => {
    const a = i > 0 ? segment(i - 1) : segment(i);
    const b = i < profile.length - 1 ? segment(i) : segment(i - 1);
    const z = a[0] + b[0];
    const y = a[1] + b[1];
    const len = Math.hypot(z, y) || 1;
    return [z / len, y / len];
  });
}

export function mulchProfile(rules: Rules = STRAWBERRY_PLOT): Point2[] {
  const bed = bedProfile(rules.bed);
  const floor = rules.bed.height * (1 - rules.bed.cover);
  const b = rules.bed.bottom / 2;
  const t = rules.bed.top / 2;
  const edge = b - ((b - t) * floor) / rules.bed.height;
  const clipped: Point2[] = [[-edge, floor], ...bed.slice(1, -1), [edge, floor]];
  const normals = profileNormals(clipped);
  return clipped.map(([z, y], i) => {
    const [nz, ny] = normals[i] ?? [0, 1];
    return [z + nz * rules.mulch.lip, y + ny * rules.mulch.lip];
  });
}

export function extrude(profile: readonly Point2[], length: number): Extruded {
  const out: Extruded = { positions: [], normals: [], uvs: [], indices: [] };
  const normals = profileNormals(profile);
  const half = length / 2;
  let along = 0;
  profile.forEach(([z, y], i) => {
    if (i > 0) {
      const [pz, py] = profile[i - 1] ?? [z, y];
      along += Math.hypot(z - pz, y - py);
    }
    const [nz, ny] = normals[i] ?? [0, 1];
    for (const x of [-half, half]) {
      out.positions.push(x, y, z);
      out.normals.push(0, ny, nz);
      out.uvs.push(x, along);
    }
  });
  for (let i = 0; i < profile.length - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    out.indices.push(a, c, b, b, c, d);
  }
  for (const side of [-1, 1]) {
    const base = out.positions.length / 3;
    for (const [z, y] of profile) {
      out.positions.push(side * half, y, z);
      out.normals.push(side, 0, 0);
      out.uvs.push(z, y);
    }
    for (let k = 1; k < profile.length - 1; k++)
      if (side > 0) out.indices.push(base, base + k, base + k + 1);
      else out.indices.push(base, base + k + 1, base + k);
  }
  return out;
}
