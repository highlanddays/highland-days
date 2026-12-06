import { rng, type Rng } from '../../textures/noise.ts';

export type Vec3 = [number, number, number];
type Range = readonly [number, number];

export interface BranchLevel {
  children: Range;
  start: Range;
  angle: Range;
  length: Range;
  radius: number;
  segments: number;
  radial: number;
  curve: number;
  lift: number;
  taper?: number;
  shrink?: number;
}

export interface Species {
  seed: number;
  height: Range;
  radius: Range;
  lean: number;
  levels: readonly BranchLevel[];
  leaves: { level: number; perBranch: Range; size: Range; along: Range; tilt: number };
  bark: { tile: number };
  cells: number;
  clump?: { count: Range; spread: number; lean: number };
  blades?: { level: number; width: Range; petiole: number; fold: number };
}

export interface Branch {
  level: number;
  points: Vec3[];
  radii: number[];
  width?: number;
}

export interface Card {
  base: Vec3;
  up: Vec3;
  right: Vec3;
  size: number;
  cell: number;
  tint: number;
}

export interface TreeShape {
  branches: Branch[];
  cards: Card[];
}

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(...a) || 1));

export function perpendicular(d: Vec3): Vec3 {
  return normalize(Math.abs(d[1]) < 0.9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0]));
}

export function rotateAround(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c)));
}

const pick = (random: Rng, [a, b]: Range) => a + (b - a) * random();

function pointAt(branch: Branch, t: number): { point: Vec3; dir: Vec3; radius: number } {
  const f = t * (branch.points.length - 1);
  const i = Math.min(branch.points.length - 2, Math.floor(f));
  const k = f - i;
  const a = branch.points[i] ?? [0, 0, 0];
  const b = branch.points[i + 1] ?? a;
  return {
    point: add(a, scale(sub(b, a), k)),
    dir: normalize(sub(b, a)),
    radius: (branch.radii[i] ?? 0) * (1 - k) + (branch.radii[i + 1] ?? 0) * k,
  };
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export function growTree(species: Species, variant: number): TreeShape {
  const random = rng(species.seed * 7919 + variant * 104729);
  const branches: Branch[] = [];
  const cards: Card[] = [];
  const grow = (origin: Vec3, dir: Vec3, length: number, radius: number, level: number) => {
    const cfg = species.levels[level];
    if (!cfg) return;
    const points: Vec3[] = [origin];
    const radii = [radius];
    let d = dir;
    const step = length / cfg.segments;
    for (let i = 1; i <= cfg.segments; i++) {
      const wobble: Vec3 = [random() - 0.5, (random() - 0.5) * 0.3, random() - 0.5];
      d = normalize(add(add(d, scale(wobble, cfg.curve)), [0, cfg.lift, 0]));
      points.push(add(points[i - 1] ?? origin, scale(d, step)));
      radii.push(radius * (1 - ((cfg.shrink ?? 0.8) * i) / cfg.segments));
    }
    const branch: Branch = { level, points, radii };
    if (species.blades?.level === level) branch.width = pick(random, species.blades.width);
    branches.push(branch);
    const next = species.levels[level + 1];
    if (next) {
      const count = Math.round(pick(random, next.children));
      const roll0 = random() * Math.PI * 2;
      for (let k = 0; k < count; k++) {
        const t = pick(random, next.start) + ((next.start[1] - next.start[0]) * k) / Math.max(1, count) / 2;
        const at = pointAt(branch, Math.min(0.98, t));
        const axis = rotateAround(perpendicular(at.dir), at.dir, roll0 + k * GOLDEN + (random() - 0.5) * 0.6);
        const childDir = normalize(rotateAround(at.dir, axis, (pick(random, next.angle) * Math.PI) / 180));
        grow(at.point, childDir, length * pick(random, next.length) * (1 - (next.taper ?? 0.35) * t), at.radius * next.radius, level + 1);
      }
    }
    if (level >= species.leaves.level) {
      const count = Math.round(pick(random, species.leaves.perBranch));
      for (let k = 0; k < count; k++) {
        const at = pointAt(branch, pick(random, species.leaves.along));
        const out = normalize(add(perpendicular(at.dir), [random() - 0.5, random() - 0.5, random() - 0.5]));
        const up = normalize(add(add(scale(at.dir, 0.6), scale(out, 0.7)), [0, species.leaves.tilt, 0]));
        const right = normalize(rotateAround(perpendicular(up), up, random() * Math.PI));
        cards.push({
          base: at.point,
          up,
          right,
          size: pick(random, species.leaves.size),
          cell: Math.floor(random() * species.cells),
          tint: random(),
        });
      }
    }
  };
  const clump = species.clump;
  if (!clump) {
    const lean: Vec3 = [(random() - 0.5) * species.lean, 1, (random() - 0.5) * species.lean];
    grow([0, 0, 0], normalize(lean), pick(random, species.height), pick(random, species.radius), 0);
    return { branches, cards };
  }
  const count = Math.round(pick(random, clump.count));
  for (let r = 0; r < count; r++) {
    const a = r * GOLDEN + random() * 0.5;
    const reach = Math.sqrt((r + 0.5) / count);
    const out: Vec3 = [Math.cos(a), 0, Math.sin(a)];
    const wobble: Vec3 = [(random() - 0.5) * species.lean, 1, (random() - 0.5) * species.lean];
    const dir = normalize(add(wobble, scale(out, clump.lean * (0.3 + 0.7 * reach))));
    grow(scale(out, clump.spread * reach), dir, pick(random, species.height), pick(random, species.radius), 0);
  }
  return { branches, cards };
}

export interface MeshData {
  position: number[];
  normal: number[];
  uv: number[];
  color: number[];
  sway: number[];
  index: number[];
}

const emptyMesh = (): MeshData => ({ position: [], normal: [], uv: [], color: [], sway: [], index: [] });

export function leafOverdraw(shape: TreeShape): number {
  if (shape.cards.length === 0) return 0;
  const xs = shape.cards.map((c) => c.base[0]);
  const zs = shape.cards.map((c) => c.base[2]);
  const radius = (values: number[]) => (Math.max(...values) - Math.min(...values)) / 2 + 0.5;
  const area = shape.cards.reduce((sum, c) => sum + c.size * c.size, 0);
  return area / (Math.PI * radius(xs) * radius(zs));
}

export function treeTop(shape: TreeShape): number {
  let top = 0;
  for (const b of shape.branches) for (const p of b.points) top = Math.max(top, p[1]);
  for (const c of shape.cards) top = Math.max(top, c.base[1] + c.size);
  return top || 1;
}

const bend = (y: number, top: number) => Math.min(1, Math.max(0, y / top)) ** 2;

export function leafTint(tint: number, depth: number): Vec3 {
  const shade = 0.74 + 0.26 * Math.min(1, Math.max(0, depth));
  return [shade * (0.9 + 0.1 * tint), shade * (0.95 + 0.05 * tint), shade * (0.92 - 0.14 * tint)];
}

export function barkMesh(shape: TreeShape, species: Species): MeshData {
  const mesh = emptyMesh();
  const top = treeTop(shape);
  for (const branch of shape.branches) {
    if (branch.level > species.leaves.level || (species.blades && branch.level >= species.blades.level)) continue;
    const radial = species.levels[branch.level]?.radial ?? 4;
    const base = mesh.position.length / 3;
    let travelled = 0;
    let n = perpendicular(normalize(sub(branch.points[1] ?? [0, 1, 0], branch.points[0] ?? [0, 0, 0])));
    const around = Math.max(1, Math.round((2 * Math.PI * (branch.radii[0] ?? 0.1)) / species.bark.tile));
    branch.points.forEach((p, i) => {
      const prev = branch.points[Math.max(0, i - 1)] ?? p;
      const next = branch.points[Math.min(branch.points.length - 1, i + 1)] ?? p;
      const t = normalize(sub(next, prev));
      n = normalize(sub(n, scale(t, dot(n, t))));
      const b = cross(t, n);
      if (i > 0) travelled += Math.hypot(...sub(p, prev));
      for (let j = 0; j <= radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const dir = add(scale(n, Math.cos(a)), scale(b, Math.sin(a)));
        const at = add(p, scale(dir, branch.radii[i] ?? 0));
        mesh.position.push(...at);
        mesh.color.push(1, 1, 1);
        mesh.sway.push(bend(at[1], top), 0);
        mesh.normal.push(...dir);
        mesh.uv.push((j / radial) * around, travelled / species.bark.tile);
      }
    });
    const ring = radial + 1;
    for (let i = 0; i < branch.points.length - 1; i++)
      for (let j = 0; j < radial; j++) {
        const a = base + i * ring + j;
        const c = a + ring;
        mesh.index.push(a, c, a + 1, a + 1, c, c + 1);
      }
  }
  return mesh;
}

export function leafMesh(shape: TreeShape, cellsPerRow: number): MeshData {
  const mesh = emptyMesh();
  const center = scale(
    shape.cards.reduce<Vec3>((s, c) => add(s, c.base), [0, 0, 0]),
    1 / Math.max(1, shape.cards.length),
  );
  const cell = 1 / cellsPerRow;
  const top = treeTop(shape);
  const reach = Math.max(1e-6, ...shape.cards.map((c) => Math.hypot(...sub(c.base, center))));
  for (const card of shape.cards) {
    const tint = leafTint(card.tint, Math.hypot(...sub(card.base, center)) / reach);
    const base = mesh.position.length / 3;
    const half = scale(card.right, card.size / 2);
    const tip = add(card.base, scale(card.up, card.size));
    const facing = normalize(cross(card.right, card.up));
    const u0 = (card.cell % cellsPerRow) * cell;
    const v0 = Math.floor(card.cell / cellsPerRow) * cell;
    const corners: [Vec3, number, number, number][] = [
      [sub(card.base, half), u0, v0 + cell, 0.25],
      [add(card.base, half), u0 + cell, v0 + cell, 0.25],
      [add(tip, half), u0 + cell, v0, 1],
      [sub(tip, half), u0, v0, 1],
    ];
    for (const [p, u, v, flutter] of corners) {
      mesh.color.push(...tint);
      mesh.sway.push(bend(p[1], top), flutter);
      const outward = normalize(add(sub(p, center), [0, 0.6, 0]));
      const n = normalize(add(scale(outward, 0.8), scale(facing, dot(facing, outward) >= 0 ? 0.2 : -0.2)));
      mesh.position.push(...p);
      mesh.normal.push(...n);
      mesh.uv.push(u, v);
    }
    mesh.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return mesh;
}

export const bladeWidth = (f: number, petiole: number): number =>
  f < petiole ? 0.06 : Math.max(0.06, Math.sin((Math.PI * (f - petiole)) / (1 - petiole)) ** 0.45);

export function bladeMesh(shape: TreeShape, species: Species): MeshData {
  const mesh = emptyMesh();
  const blades = species.blades;
  if (!blades) return mesh;
  const top = treeTop(shape);
  for (const branch of shape.branches) {
    if (branch.level !== blades.level) continue;
    const width = branch.width ?? blades.width[0];
    const n = branch.points.length;
    const base = mesh.position.length / 3;
    branch.points.forEach((p, i) => {
      const f = i / (n - 1);
      const t = normalize(sub(branch.points[Math.min(n - 1, i + 1)] ?? p, branch.points[Math.max(0, i - 1)] ?? p));
      const side = Math.abs(t[1]) < 0.98 ? normalize(cross(t, [0, 1, 0])) : perpendicular(t);
      const lift = cross(side, t);
      const up = lift[1] < 0 ? scale(lift, -1) : lift;
      const half = (width / 2) * bladeWidth(f, blades.petiole);
      for (const s of [-1, 0, 1]) {
        const at = add(add(p, scale(side, s * half)), scale(up, s === 0 ? blades.fold * half : 0));
        mesh.position.push(...at);
        mesh.normal.push(...normalize(add(up, scale(side, s * blades.fold))));
        mesh.uv.push((s + 1) / 2, f);
        const tone = 0.84 + 0.16 * f;
        mesh.color.push(tone, tone, tone);
        mesh.sway.push(bend(at[1], top), 0.25 + 0.75 * f);
      }
    });
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < 2; j++) {
        const a = base + i * 3 + j;
        mesh.index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      }
  }
  return mesh;
}

export interface LodLevel {
  maxLevel: number;
  every: number;
  grow: number;
  radial: number;
  stride: number;
}

const thin = (branch: Branch, stride: number): Branch => {
  const keep = branch.points.map((_, i) => i).filter((i) => i % stride === 0 || i === branch.points.length - 1);
  return { ...branch, points: keep.map((i) => branch.points[i] ?? [0, 0, 0]), radii: keep.map((i) => branch.radii[i] ?? 0) };
};

export function lodShape(shape: TreeShape, lod: LodLevel): TreeShape {
  return {
    branches: shape.branches.filter((b) => b.level <= lod.maxLevel).map((b) => thin(b, lod.stride)),
    cards: shape.cards.filter((_, i) => i % lod.every === 0).map((c) => ({ ...c, size: c.size * lod.grow })),
  };
}

export const lodSpecies = (species: Species, lod: LodLevel): Species => ({
  ...species,
  levels: species.levels.map((l) => ({ ...l, radial: Math.max(3, Math.round(l.radial * lod.radial)) })),
});
