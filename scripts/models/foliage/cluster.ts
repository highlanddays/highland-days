import { blank, sample, type Rgba } from '../../lib/image.ts';
import { rng } from '../../textures/noise.ts';

export interface Sprite {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface LeafSource {
  color: Rgba;
  opacity: Rgba;
  normal: Rgba;
  roughness: Rgba;
}

export interface ClusterStyle {
  leaves: [number, number];
  length: [number, number];
  spread: [number, number];
  shade: [number, number];
  twig: readonly [number, number, number];
  twigWidth: number;
}

export interface ClusterMaps {
  color: Rgba;
  normal: Rgba;
  orm: Rgba;
}

export function findSprites(opacity: Rgba, minArea: number): Sprite[] {
  const { width, height, data } = opacity;
  const seen = new Uint8Array(width * height);
  const sprites: Sprite[] = [];
  const solid = (i: number) => (data[i * 4] ?? 0) > 127;
  for (let start = 0; start < width * height; start++) {
    if (seen[start] || !solid(start)) continue;
    const stack = [start];
    seen[start] = 1;
    const box = { x0: width, y0: height, x1: 0, y1: 0 };
    let area = 0;
    while (stack.length > 0) {
      const i = stack.pop() ?? 0;
      const x = i % width;
      const y = Math.floor(i / width);
      area++;
      box.x0 = Math.min(box.x0, x);
      box.y0 = Math.min(box.y0, y);
      box.x1 = Math.max(box.x1, x + 1);
      box.y1 = Math.max(box.y1, y + 1);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        const n = ny * width + nx;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height || seen[n] || !solid(n)) continue;
        seen[n] = 1;
        stack.push(n);
      }
    }
    if (area >= minArea) sprites.push(box);
  }
  return sprites.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function rotateNormal(nx: number, ny: number, angle: number): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [nx * c + ny * s, -nx * s + ny * c];
}

export interface Placed {
  sprite: Sprite;
  baseX: number;
  baseY: number;
  angle: number;
  scale: number;
  shade: number;
}

export function stamp(maps: ClusterMaps, source: LeafSource, leaf: Placed, ox: number, oy: number, cell: number): void {
  const { sprite, baseX, baseY, angle, scale, shade } = leaf;
  const w = sprite.x1 - sprite.x0;
  const h = sprite.y1 - sprite.y0;
  const ux = Math.sin(angle);
  const uy = -Math.cos(angle);
  const rx = Math.cos(angle);
  const ry = Math.sin(angle);
  const reach = Math.hypot(w, h) * scale;
  const sw = source.color.width;
  const sh = source.color.height;
  for (let y = Math.max(0, Math.floor(baseY - reach)); y < Math.min(cell, Math.ceil(baseY + reach)); y++)
    for (let x = Math.max(0, Math.floor(baseX - reach)); x < Math.min(cell, Math.ceil(baseX + reach)); x++) {
      const dx = x + 0.5 - baseX;
      const dy = y + 0.5 - baseY;
      const a = (dx * rx + dy * ry) / scale;
      const b = (dx * ux + dy * uy) / scale;
      const px = sprite.x0 + w / 2 + a;
      const py = sprite.y1 - b;
      if (px < sprite.x0 || px >= sprite.x1 || py < sprite.y0 || py >= sprite.y1) continue;
      const alpha = sample(source.opacity, px / sw, py / sh)[0] / 255;
      if (alpha < 0.05) continue;
      const at = ((oy + y) * maps.color.width + ox + x) * 4;
      const color = sample(source.color, px / sw, py / sh);
      const [nr, ng, nb] = sample(source.normal, px / sw, py / sh);
      const [tx, ty] = rotateNormal(nr / 127.5 - 1, ng / 127.5 - 1, angle);
      const rough = sample(source.roughness, px / sw, py / sh)[0];
      const prev = (maps.color.data[at + 3] ?? 0) / 255;
      const keep = 1 - alpha;
      for (let c = 0; c < 3; c++) maps.color.data[at + c] = lerp((color[c] ?? 0) * shade, maps.color.data[at + c] ?? 0, keep * prev);
      maps.color.data[at + 3] = Math.round(255 * Math.max(prev, alpha));
      maps.normal.data[at] = Math.round((tx + 1) * 127.5);
      maps.normal.data[at + 1] = Math.round((ty + 1) * 127.5);
      maps.normal.data[at + 2] = nb;
      maps.normal.data[at + 3] = 255;
      maps.orm.data[at] = Math.round(255 * Math.min(1, 0.8 + 0.2 * shade));
      maps.orm.data[at + 1] = Math.max(rough, 215);
      maps.orm.data[at + 2] = 0;
      maps.orm.data[at + 3] = 255;
    }
}

function drawTwig(
  maps: ClusterMaps,
  points: [number, number][],
  width: number,
  color: readonly number[],
  ox: number,
  oy: number,
  cell: number,
): void {
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i] ?? [0, 0];
    const [bx, by] = points[i + 1] ?? [0, 0];
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay));
    for (let s = 0; s <= steps; s++) {
      const t = s / Math.max(1, steps);
      const cx = lerp(ax, bx, t);
      const cy = lerp(ay, by, t);
      const r = (width * (1 - (i + t) / points.length) + 1) / 2;
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(cell - 1, Math.ceil(cy + r)); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(cell - 1, Math.ceil(cx + r)); x++) {
          if (Math.hypot(x - cx, y - cy) > r) continue;
          const at = ((oy + y) * maps.color.width + ox + x) * 4;
          maps.color.data.set([color[0] ?? 0, color[1] ?? 0, color[2] ?? 0, 255], at);
          maps.normal.data.set([128, 128, 255, 255], at);
          maps.orm.data.set([200, 220, 0, 255], at);
        }
    }
  }
}

export function buildCluster(
  source: LeafSource,
  sprites: readonly Sprite[],
  style: ClusterStyle,
  cell: number,
  cells: number,
  seed: number,
): ClusterMaps {
  const size = cell * cells;
  const maps: ClusterMaps = {
    color: blank(size, size),
    normal: blank(size, size, [128, 128, 255, 255]),
    orm: blank(size, size, [255, 160, 0, 255]),
  };
  const random = rng(seed);
  const between = ([a, b]: [number, number]) => lerp(a, b, random());
  for (let index = 0; index < cells * cells; index++) {
    const ox = (index % cells) * cell;
    const oy = Math.floor(index / cells) * cell;
    const bend = (random() - 0.5) * cell * 0.25;
    const twig: [number, number][] = Array.from({ length: 6 }, (_, i) => {
      const t = i / 5;
      return [cell / 2 + bend * t * t, cell * (0.98 - 0.8 * t)];
    });
    drawTwig(maps, twig, style.twigWidth, style.twig, ox, oy, cell);
    const count = Math.round(between(style.leaves));
    const leaves: Placed[] = [];
    for (let i = 0; i < count; i++) {
      const t = 0.15 + (0.85 * i) / Math.max(1, count - 1);
      const p = Math.min(4.999, t * 5);
      const [ax, ay] = twig[Math.floor(p)] ?? [0, 0];
      const [bx, by] = twig[Math.floor(p) + 1] ?? [ax, ay];
      const f = p - Math.floor(p);
      const side = i === count - 1 ? 0 : i % 2 === 0 ? 1 : -1;
      const sprite = sprites[Math.floor(random() * sprites.length)] ?? { x0: 0, y0: 0, x1: 1, y1: 1 };
      const length = cell * between(style.length) * (0.75 + 0.25 * Math.sin(Math.PI * t));
      leaves.push({
        sprite,
        baseX: lerp(ax, bx, f),
        baseY: lerp(ay, by, f),
        angle: side * between(style.spread) * (Math.PI / 180) + (random() - 0.5) * 0.2,
        scale: length / (sprite.y1 - sprite.y0),
        shade: between(style.shade),
      });
    }
    for (const leaf of leaves.sort(() => random() - 0.5)) stamp(maps, source, leaf, ox, oy, cell);
  }
  bleed(maps.color);
  return maps;
}

export function bleed(color: Rgba): void {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i < color.data.length; i += 4)
    if ((color.data[i + 3] ?? 0) > 127) {
      r += color.data[i] ?? 0;
      g += color.data[i + 1] ?? 0;
      b += color.data[i + 2] ?? 0;
      n++;
    }
  if (n === 0) return;
  for (let i = 0; i < color.data.length; i += 4) if ((color.data[i + 3] ?? 0) === 0) color.data.set([r / n, g / n, b / n], i);
}

export function bakeShading(maps: ClusterMaps, light: readonly [number, number, number], ambient: number): void {
  const length = Math.hypot(...light);
  const [lx, ly, lz] = light.map((v) => v / length) as [number, number, number];
  const { color, normal } = maps;
  for (let i = 0; i < color.data.length; i += 4) {
    if ((color.data[i + 3] ?? 0) === 0) continue;
    const nx = (normal.data[i] ?? 128) / 127.5 - 1;
    const ny = (normal.data[i + 1] ?? 128) / 127.5 - 1;
    const nz = (normal.data[i + 2] ?? 255) / 127.5 - 1;
    const lit = ambient + (1 - ambient) * Math.max(0, (nx * lx + ny * ly + nz * lz) / (Math.hypot(nx, ny, nz) || 1));
    for (let c = 0; c < 3; c++) color.data[i + c] = Math.round((color.data[i + c] ?? 0) * lit);
  }
}
