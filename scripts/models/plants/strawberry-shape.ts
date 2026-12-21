import { blank, type Rgba } from '../../lib/image.ts';
import { fbm, hash2, rng, type Rng } from '../../textures/noise.ts';
import { add, cross, normalize, perpendicular, scale, sub, type MeshData, type Vec3 } from '../trees/skeleton.ts';

export type Rect = readonly [number, number, number, number];

export const STRAWBERRY_ATLAS = {
  leaf: [
    [0, 0, 0.5, 0.5],
    [0.5, 0, 1, 0.5],
  ] as readonly Rect[],
  berry: [
    [0, 0.5, 0.25, 1],
    [0.25, 0.5, 0.5, 1],
  ] as readonly Rect[],
  calyx: [0.5, 0.5, 0.75, 0.75] as Rect,
  flower: [0.75, 0.5, 1, 0.75] as Rect,
  stem: [0.5, 0.75, 1, 1] as Rect,
} as const;

export const STRAWBERRY_PLANT = {
  seed: 41,
  variants: 3,
  leaves: [7, 9] as const,
  reach: [0.085, 0.035] as const,
  height: [0.1, 0.17] as const,
  raise: [0.14, 0.7] as const,
  size: [0.17, 0.14] as const,
  droop: 0.16,
  leafBase: 0.08,
  petiole: { radius: 0.003, segments: 3 },
  peduncle: 4,
  berries: [1, 3] as const,
  berry: { length: 0.042, radius: 0.017, radial: 5, ripe: 0.6, reach: [0.07, 0.12] as const, ground: 0.006, lean: 0.35 },
  profile: [
    [0, 0.5],
    [0.25, 1],
    [0.6, 0.85],
    [0.85, 0.45],
    [1, 0],
  ] as readonly (readonly [number, number])[],
  calyx: 0.042,
  flowers: [0, 1] as const,
  flower: { size: 0.032, height: [0.11, 0.15] as const },
  sway: 0.12,
  maxTriangles: 200,
} as const;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const INSET = 0.004;
const pick = (random: Rng, [a, b]: readonly [number, number]) => a + (b - a) * random();
const count = (random: Rng, [a, b]: readonly [number, number]) => a + Math.floor(random() * (b - a + 1));

const emptyMesh = (): MeshData => ({ position: [], normal: [], uv: [], color: [], sway: [], index: [] });

function vertex(mesh: MeshData, p: Vec3, n: Vec3, u: number, v: number, sway: number, flutter: number, tint: Vec3 = [1, 1, 1]): number {
  mesh.position.push(...p);
  mesh.normal.push(...normalize(n));
  mesh.uv.push(u, v);
  mesh.color.push(...tint);
  mesh.sway.push(sway, flutter);
  return mesh.position.length / 3 - 1;
}

const bezier = (a: Vec3, b: Vec3, c: Vec3, t: number): Vec3 => add(add(scale(a, (1 - t) ** 2), scale(b, 2 * (1 - t) * t)), scale(c, t * t));

function stalk(mesh: MeshData, points: readonly Vec3[], radius: number, sway: (y: number) => number): void {
  const [u0, v0, u1, v1] = STRAWBERRY_ATLAS.stem;
  const base = mesh.position.length / 3;
  points.forEach((p, i) => {
    const t = normalize(sub(points[Math.min(points.length - 1, i + 1)] ?? p, points[Math.max(0, i - 1)] ?? p));
    const flat = cross(t, [0, 1, 0]);
    const side = Math.hypot(...flat) > 0.2 ? normalize(flat) : perpendicular(t);
    const n = normalize(cross(side, t));
    const r = radius * (1 - 0.35 * (i / Math.max(1, points.length - 1)));
    const v = lerp(v0, v1, 0.1 + (0.8 * i) / (points.length - 1));
    vertex(mesh, add(p, scale(side, -r)), n, lerp(u0, u1, 0.1), v, sway(p[1]), 0);
    vertex(mesh, add(p, scale(side, r)), n, lerp(u0, u1, 0.9), v, sway(p[1]), 0);
  });
  for (let i = 0; i < points.length - 1; i++) {
    const a = base + i * 2;
    mesh.index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
}

function curve(a: Vec3, b: Vec3, c: Vec3, segments: number): Vec3[] {
  return Array.from({ length: segments + 1 }, (_, i) => bezier(a, b, c, i / segments));
}

function card(
  mesh: MeshData,
  center: Vec3,
  right: Vec3,
  up: Vec3,
  size: number,
  rect: Rect,
  offset: number,
  droop: number,
  sway: number,
  tint: Vec3,
): void {
  const [u0, v0, u1, v1] = rect;
  const facing = normalize(cross(right, up));
  const n = facing[1] < 0 ? scale(facing, -1) : facing;
  const base = mesh.position.length / 3;
  for (const f of [0, 1])
    for (const s of [-0.5, 0, 0.5]) {
      const bow = droop * size * (2 * s) ** 2 + droop * 0.5 * size * (2 * f - 1) ** 2 * Math.max(0, f - 0.5) * 2;
      const p = add(add(add(center, scale(right, s * size)), scale(up, (f - offset) * size)), scale(n, -bow));
      const normal = normalize(add(n, add(scale(right, s * droop * 3), scale(up, f * droop))));
      vertex(mesh, p, normal, lerp(u0 + INSET, u1 - INSET, s + 0.5), lerp(v1 - INSET, v0 + INSET, f), sway, f, tint);
    }
  for (let col = 0; col < 2; col++) {
    const a = base + col;
    mesh.index.push(a, a + 1, a + 4, a, a + 4, a + 3);
  }
}

function quad(mesh: MeshData, center: Vec3, right: Vec3, up: Vec3, size: number, rect: Rect): void {
  const [u0, v0, u1, v1] = rect;
  const facing = normalize(cross(right, up));
  const n = facing[1] < 0 ? scale(facing, -1) : facing;
  const base = mesh.position.length / 3;
  for (const [s, f] of [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ] as const)
    vertex(
      mesh,
      add(add(center, scale(right, s * size)), scale(up, f * size)),
      n,
      lerp(u0 + INSET, u1 - INSET, s + 0.5),
      lerp(v1 - INSET, v0 + INSET, f + 0.5),
      0,
      0,
    );
  mesh.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

export function berryRadius(t: number): number {
  const profile = STRAWBERRY_PLANT.profile;
  for (let i = 1; i < profile.length; i++) {
    const [t1, r1] = profile[i] ?? [1, 0];
    const [t0, r0] = profile[i - 1] ?? [0, 0];
    if (t <= t1) return lerp(r0, r1, (t - t0) / (t1 - t0 || 1));
  }
  return 0;
}

function berry(mesh: MeshData, shoulder: Vec3, axis: Vec3, rect: Rect): void {
  const { length, radius, radial } = STRAWBERRY_PLANT.berry;
  const [u0, v0, u1, v1] = rect;
  const side = perpendicular(axis);
  const other = cross(axis, side);
  const base = mesh.position.length / 3;
  const rings = STRAWBERRY_PLANT.profile.map(([t]) => t);
  for (const t of rings) {
    const r = berryRadius(t) * radius;
    const slope = ((berryRadius(Math.min(1, t + 0.05)) - berryRadius(Math.max(0, t - 0.05))) * radius) / (0.1 * length);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const dir = add(scale(side, Math.cos(a)), scale(other, Math.sin(a)));
      const n = r > 1e-5 ? add(dir, scale(axis, -slope)) : axis;
      vertex(mesh, add(add(shoulder, scale(axis, t * length)), scale(dir, r)), n, lerp(u0, u1, j / radial), lerp(v0, v1, t), 0, 0);
    }
  }
  const ring = radial + 1;
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < radial; j++) {
      const a = base + i * ring + j;
      if (i === rings.length - 2) mesh.index.push(a, a + ring, a + 1);
      else mesh.index.push(a, a + ring, a + 1, a + 1, a + ring, a + ring + 1);
    }
  const cap = vertex(mesh, shoulder, scale(axis, -1), lerp(u0, u1, 0.5), v0, 0, 0);
  for (let j = 0; j < radial; j++) mesh.index.push(cap, base + j + 1, base + j);
}

export function strawberryMesh(variant: number): MeshData {
  const plant = STRAWBERRY_PLANT;
  const random = rng(plant.seed + variant * 977);
  const mesh = emptyMesh();
  const top = plant.height[1] + plant.size[1];
  const sway = (y: number) => plant.sway * Math.min(1, Math.max(0, y / top)) ** 2;
  const crown: Vec3 = [0, 0.012, 0];
  const leaves = count(random, plant.leaves);
  const turn = random() * Math.PI * 2;
  for (let i = 0; i < leaves; i++) {
    const age = i / Math.max(1, leaves - 1);
    const az = turn + i * 2.39996 + (random() - 0.5) * 0.4;
    const out: Vec3 = [Math.cos(az), 0, Math.sin(az)];
    const reach = lerp(plant.reach[0], plant.reach[1], age) * (0.85 + 0.3 * random());
    const height = lerp(plant.height[0], plant.height[1], age) * (0.9 + 0.2 * random());
    const tip = add(scale(out, reach), [0, height, 0]);
    const mid = add(scale(out, reach * 0.2), [0, height * 0.75, 0]);
    stalk(mesh, curve(crown, mid, tip, plant.petiole.segments), plant.petiole.radius, sway);
    const raise = lerp(plant.raise[0], plant.raise[1], age) + (random() - 0.5) * 0.15;
    const up = normalize(add(scale(out, Math.cos(raise)), [0, Math.sin(raise), 0]));
    const right = normalize(cross(up, [0, 1, 0]));
    const size = lerp(plant.size[0], plant.size[1], age) * (0.9 + 0.2 * random());
    const shade = 0.82 + 0.18 * age;
    const tint: Vec3 = [shade * (0.94 + 0.06 * random()), shade, shade * (0.92 + 0.08 * random())];
    const rect = STRAWBERRY_ATLAS.leaf[i % STRAWBERRY_ATLAS.leaf.length] ?? STRAWBERRY_ATLAS.leaf[0];
    if (rect) card(mesh, tip, right, up, size, rect, plant.leafBase, plant.droop, sway(tip[1]), tint);
  }
  const berries = count(random, plant.berries);
  for (let i = 0; i < berries; i++) {
    const az = turn + 0.6 + (i / berries) * Math.PI * 2 + (random() - 0.5) * 0.7;
    const out: Vec3 = [Math.cos(az), 0, Math.sin(az)];
    const axis = normalize(add(scale(out, plant.berry.lean), [0, -1, 0]));
    const shoulderY = plant.berry.ground - plant.berry.length * axis[1];
    const shoulder = add(scale(out, pick(random, plant.berry.reach)), [0, shoulderY, 0]);
    const arch = add(scale(out, 0.25 * Math.hypot(shoulder[0], shoulder[2])), [0, shoulderY + 0.06, 0]);
    stalk(mesh, curve(crown, arch, shoulder, plant.peduncle), plant.petiole.radius * 0.8, () => 0);
    const ripe = random() < plant.berry.ripe ? 0 : 1;
    berry(mesh, shoulder, axis, STRAWBERRY_ATLAS.berry[ripe] ?? STRAWBERRY_ATLAS.calyx);
    const side = perpendicular(axis);
    quad(mesh, add(shoulder, scale(axis, 0.002)), side, cross(axis, side), plant.calyx, STRAWBERRY_ATLAS.calyx);
  }
  const flowers = count(random, plant.flowers);
  for (let i = 0; i < flowers; i++) {
    const az = turn + 2.1 + i * 2.6;
    const out: Vec3 = [Math.cos(az), 0, Math.sin(az)];
    const head = add(scale(out, 0.05 + 0.03 * random()), [0, pick(random, plant.flower.height), 0]);
    stalk(mesh, curve(crown, add(scale(out, 0.01), [0, head[1] * 0.7, 0]), head, 2), plant.petiole.radius * 0.7, sway);
    const right = normalize(cross(out, [0, 1, 0]));
    card(
      mesh,
      head,
      right,
      normalize(add(out, [0, 0.35, 0])),
      plant.flower.size,
      STRAWBERRY_ATLAS.flower,
      0.5,
      0,
      sway(head[1]),
      [1, 1, 1],
    );
  }
  return mesh;
}

const at = (image: Rgba, x: number, y: number) => (y * image.width + x) * 4;

function put(image: Rgba, x: number, y: number, rgb: readonly number[], alpha = 255): void {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  const i = at(image, x, y);
  const a = alpha / 255;
  for (let c = 0; c < 3; c++) image.data[i + c] = Math.min(255, Math.max(0, Math.round(lerp(image.data[i + c] ?? 0, rgb[c] ?? 0, a))));
  image.data[i + 3] = Math.max(image.data[i + 3] ?? 0, alpha);
}

const pixels = (image: Rgba, rect: Rect) => ({
  x0: Math.round(rect[0] * image.width),
  y0: Math.round(rect[1] * image.height),
  w: Math.round((rect[2] - rect[0]) * image.width),
  h: Math.round((rect[3] - rect[1]) * image.height),
});

export function paintBerry(image: Rgba, rect: Rect, ripe: boolean, seed: number): void {
  const { x0, y0, w, h } = pixels(image, rect);
  const rows = 13;
  const cols = 9;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = y / h;
      const n = fbm(x / w, v, 6, 3, seed);
      const tone = 0.86 + 0.28 * n;
      const color = ripe
        ? [lerp(205, 176, v) * tone, lerp(42, 14, v) * tone, lerp(44, 30, v) * tone]
        : [lerp(214, 236, v) * tone, lerp(222, 150, v ** 1.6) * tone, lerp(170, 142, v) * tone];
      const row = v * rows;
      const shift = Math.floor(row) % 2 === 0 ? 0 : 0.5;
      const col = (x / w) * cols + shift;
      const dx = (col - Math.floor(col) - 0.5) * (w / cols);
      const dy = (row - Math.floor(row) - 0.5) * (h / rows);
      const jx = (hash2(Math.floor(col), Math.floor(row), seed) - 0.5) * (w / cols) * 0.35;
      const jy = (hash2(Math.floor(row), Math.floor(col), seed + 7) - 0.5) * (h / rows) * 0.3;
      const d = Math.hypot((dx + jx) * 1.25, (dy + jy) * 0.85);
      const seedSize = (w / cols) * 0.16 * (1 - 0.6 * v);
      if (d < seedSize) {
        const seedColor = ripe ? [232, 196, 78] : [190, 200, 110];
        put(
          image,
          x0 + x,
          y0 + y,
          seedColor.map((c) => c * (0.8 + 0.2 * tone)),
        );
      } else if (d < seedSize * 1.9)
        put(
          image,
          x0 + x,
          y0 + y,
          color.map((c) => c * 0.72),
        );
      else put(image, x0 + x, y0 + y, color);
    }
}

function star(image: Rgba, rect: Rect, inside: (r: number, angle: number) => readonly number[] | null): void {
  const { x0, y0, w, h } = pixels(image, rect);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5) / w - 0.5;
      const dy = (y + 0.5) / h - 0.5;
      const color = inside(Math.hypot(dx, dy) * 2, Math.atan2(dy, dx));
      if (color) put(image, x0 + x, y0 + y, color);
    }
}

export function paintCalyx(image: Rgba, rect: Rect, seed: number): void {
  const lobes = 8;
  star(image, rect, (r, angle) => {
    const wobble = hash2(Math.floor(((angle + Math.PI) / (2 * Math.PI)) * lobes), 0, seed) * 0.15;
    const lobe = Math.abs(Math.cos((angle * lobes) / 2)) ** 3;
    if (r > 0.3 + (0.62 - wobble) * lobe) return null;
    const shade = 0.75 + 0.25 * lobe;
    return [62 * shade + 30 * (1 - r), 112 * shade + 20 * (1 - r), 42 * shade];
  });
}

export function paintFlower(image: Rgba, rect: Rect): void {
  const petals = 5;
  star(image, rect, (r, angle) => {
    if (r < 0.26) {
      const dots = Math.abs(Math.sin(angle * 9) * Math.sin(r * 40));
      return dots > 0.7 ? [196, 150, 40] : [236, 200, 64];
    }
    const k = ((angle + Math.PI) / (2 * Math.PI)) * petals;
    const local = (k - Math.floor(k) - 0.5) * ((2 * Math.PI) / petals);
    const px = r * Math.cos(local) - 0.55;
    const py = r * Math.sin(local);
    if (Math.hypot(px, py * 1.05) > 0.4) return null;
    const vein = 0.94 + 0.06 * Math.cos(local * 18);
    return [250 * vein, 248 * vein, 240 * vein];
  });
}

export function paintStem(image: Rgba, rect: Rect, seed: number): void {
  const { x0, y0, w, h } = pixels(image, rect);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const n = fbm(x / w, y / h, 8, 3, seed);
      const tone = 0.85 + 0.3 * n;
      put(image, x0 + x, y0 + y, [92 * tone, 128 * tone, 52 * tone]);
    }
}

export function strawberryExtras(image: Rgba, seed: number): void {
  const [ripe, half] = STRAWBERRY_ATLAS.berry;
  if (ripe) paintBerry(image, ripe, true, seed);
  if (half) paintBerry(image, half, false, seed + 1);
  paintCalyx(image, STRAWBERRY_ATLAS.calyx, seed);
  paintFlower(image, STRAWBERRY_ATLAS.flower);
  paintStem(image, STRAWBERRY_ATLAS.stem, seed);
}

export const atlasOf = (size: number): Rgba => blank(size, size);

export const triangles = (mesh: MeshData): number => mesh.index.length / 3;
