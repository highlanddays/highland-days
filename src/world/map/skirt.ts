import { HEIGHT_STEP, TERRAIN_SHAPE, WATER, WORLD_EDGE } from '../../config/world';
import { layerIndex } from './blend';
import { heightAt, normalAt, undulation, valueNoise } from './height';
import { heightfieldOf, reliefOf, seedOf, tileIndex, type AreaData } from './logic';
import { shoreShade, type TerrainMesh } from './terrain';
import { wetTile, kindAt } from './tiles';

type Edge = Pick<AreaData, 'id' | 'width' | 'height' | 'terrain' | 'heights' | 'objects' | 'settings'>;

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const FLAT_TERRAIN = new Set<string>(TERRAIN_SHAPE.flatTerrain);
const FLAT_KINDS = new Set<string>(TERRAIN_SHAPE.flatKinds);

export function edgeLines(width: number, height: number, cell: number): { xs: number[]; zs: number[] } {
  const rings = [...WORLD_EDGE.rings];
  const inner = (n: number) => Array.from({ length: Math.round(n / cell) + 1 }, (_, i) => i * cell);
  const wrap = (n: number) => [...rings.map((r) => -r).reverse(), ...inner(n), ...rings.map((r) => n + r)];
  return { xs: wrap(width), zs: wrap(height) };
}

export function flatEdgePoints(area: Edge): [number, number][] {
  const { width: W, height: H } = area;
  const flat = (tx: number, ty: number) =>
    FLAT_TERRAIN.has(kindAt(area.terrain, tileIndex(area, tx, ty)) ?? '') ||
    area.objects.some(
      (o) => (FLAT_KINDS.has(o.kind) || o.kind === 'road') && tx + 1 > o.x && tx < o.x + o.w && ty + 1 > o.y && ty < o.y + o.h,
    );
  const out: [number, number][] = [];
  for (let tx = 0; tx < W; tx++) {
    if (flat(tx, 0)) out.push([tx, 0], [tx + 0.5, 0], [tx + 1, 0]);
    if (flat(tx, H - 1)) out.push([tx, H], [tx + 0.5, H], [tx + 1, H]);
  }
  for (let ty = 0; ty < H; ty++) {
    if (flat(0, ty)) out.push([0, ty], [0, ty + 0.5], [0, ty + 1]);
    if (flat(W - 1, ty)) out.push([W, ty], [W, ty + 0.5], [W, ty + 1]);
  }
  return out;
}

const edgeTiles = (area: Edge, cx: number, cz: number): number[] => {
  const xs = [...new Set([Math.floor(cx - 1e-6), Math.floor(cx + 1e-6)])].filter((t) => t >= 0 && t < area.width);
  const zs = [...new Set([Math.floor(cz - 1e-6), Math.floor(cz + 1e-6)])].filter((t) => t >= 0 && t < area.height);
  return zs.flatMap((tz) => xs.map((tx) => tileIndex(area, tx, tz)));
};

export interface EdgeShape {
  height: (x: number, z: number) => number;
  project: (x: number, z: number) => { x: number; z: number; d: number };
  surface: (x: number, z: number) => number | null;
}

export function edgeShape(area: Edge): EdgeShape {
  const hf = heightfieldOf(area);
  const relief = reliefOf(area);
  const seed = seedOf(area.id);
  const flats = flatEdgePoints(area);
  const project = (x: number, z: number) => {
    const cx = Math.min(area.width, Math.max(0, x));
    const cz = Math.min(area.height, Math.max(0, z));
    return { x: cx, z: cz, d: Math.hypot(x - cx, z - cz) };
  };
  const spring = (cx: number, cz: number): number | null => {
    const tiles = edgeTiles(area, cx, cz);
    if (tiles.length === 0 || tiles.some((i) => !wetTile(area.terrain, i))) return null;
    const top = Math.max(...tiles.map((i) => area.heights[i] ?? 0));
    return top > 0 ? top * HEIGHT_STEP : null;
  };
  const gaps = new Map<string, number>();
  const flatGap = (cx: number, cz: number) => {
    const key = `${String(cx)}:${String(cz)}`;
    let gap = gaps.get(key);
    if (gap === undefined) {
      gap = flats.reduce((best, [fx, fz]) => Math.min(best, Math.hypot(fx - cx, fz - cz)), Infinity);
      gaps.set(key, gap);
    }
    return gap;
  };
  const { hill } = WORLD_EDGE;
  const surfaces = new Map<number, number | null>();
  const span = Math.max(area.width, area.height) + 3;
  const sides = (v: number) => (Math.floor(v - 1e-6) + 1) * span + Math.floor(v + 1e-6) + 1;
  const tileKey = (x: number, z: number) => sides(x) * span * span + sides(z);
  return {
    project,
    height: (x, z) => {
      const p = project(x, z);
      const edge = heightAt(hf, p.x, p.z);
      if (p.d === 0) return edge;
      const land = spring(p.x, p.z);
      let h = land === null ? edge : edge + (land - edge) * smoothstep(0, WORLD_EDGE.spring, p.d);
      const open = smoothstep(0, WORLD_EDGE.flatFalloff + p.d * WORLD_EDGE.flatSpread, flatGap(p.x, p.z));
      if (relief) h += undulation(x, z, seed, relief) * smoothstep(0, WORLD_EDGE.near, p.d) * open;
      h += hill.amp * (valueNoise(x / hill.size, z / hill.size, seed + 31) * 0.5 + 0.5) * smoothstep(hill.from, hill.to, p.d) * open;
      return h;
    },
    surface: (x, z) => {
      const p = project(x, z);
      const key = tileKey(p.x, p.z);
      const known = surfaces.get(key);
      if (known !== undefined) return known;
      const tiles = edgeTiles(area, Math.min(area.width - 0.5, Math.max(0.5, p.x)), Math.min(area.height - 0.5, Math.max(0.5, p.z)));
      const water = tiles.filter((i) => wetTile(area.terrain, i) && (area.heights[i] ?? 0) === 0);
      const surface = water.length > 0 && spring(p.x, p.z) === null ? WATER.surface : null;
      surfaces.set(key, surface);
      return surface;
    },
  };
}

export function buildSkirt(area: Edge): TerrainMesh {
  const mesh: TerrainMesh = {
    positions: [],
    normals: [],
    uvs: [],
    colors: [],
    layers: [],
    weights: [],
    indices: [],
    quads: { top: 0, rock: 0 },
  };
  const hf = heightfieldOf(area);
  const shape = edgeShape(area);
  const { xs, zs } = edgeLines(area.width, area.height, hf.cell);
  const grass = layerIndex('grass');
  const heights = zs.map((z) => xs.map((x) => shape.height(x, z)));
  const at = (a: number, b: number) => heights[b]?.[a] ?? 0;
  const normal = (a: number, b: number): [number, number, number] => {
    const x = xs[a] ?? 0;
    const z = zs[b] ?? 0;
    if (shape.project(x, z).d === 0) return normalAt(hf, Math.round(x / hf.cell), Math.round(z / hf.cell));
    const a0 = Math.max(0, a - 1);
    const a1 = Math.min(xs.length - 1, a + 1);
    const b0 = Math.max(0, b - 1);
    const b1 = Math.min(zs.length - 1, b + 1);
    const dx = (at(a1, b) - at(a0, b)) / ((xs[a1] ?? 0) - (xs[a0] ?? 0));
    const dz = (at(a, b1) - at(a, b0)) / ((zs[b1] ?? 0) - (zs[b0] ?? 0));
    const len = Math.hypot(dx, 1, dz);
    return [-dx / len, 1 / len, -dz / len];
  };
  const water = layerIndex('water');
  const mixAt = (x: number, z: number): Map<number, number> => {
    const p = shape.project(x, z);
    const fade = 1 - smoothstep(WORLD_EDGE.blend[0], WORLD_EDGE.blend[1], p.d);
    const river = shape.surface(p.x, p.z) !== null;
    const tiles = edgeTiles(area, p.x, p.z);
    const mix = new Map<number, number>();
    for (const i of tiles) {
      const t = kindAt(area.terrain, i) ?? 'grass';
      const l = t === 'water' && !river ? grass : layerIndex(t);
      const w = (l === water ? 1 : fade) / tiles.length;
      if (l !== grass) mix.set(l, (mix.get(l) ?? 0) + w);
    }
    return mix;
  };
  for (let b = 0; b + 1 < zs.length; b++)
    for (let a = 0; a + 1 < xs.length; a++) {
      const x0 = xs[a] ?? 0;
      const x1 = xs[a + 1] ?? 0;
      const z0 = zs[b] ?? 0;
      const z1 = zs[b + 1] ?? 0;
      if (x0 >= 0 && x1 <= area.width && z0 >= 0 && z1 <= area.height) continue;
      const corners = (
        [
          [a, b],
          [a, b + 1],
          [a + 1, b + 1],
          [a + 1, b],
        ] as const
      ).map(([ga, gb]) => ({ ga, gb, mix: mixAt(xs[ga] ?? 0, zs[gb] ?? 0) }));
      const totals = new Map<number, number>([[grass, 0]]);
      for (const c of corners) for (const [l, w] of c.mix) totals.set(l, (totals.get(l) ?? 0) + w);
      const picked = [...totals.entries()]
        .sort((p, q) => (p[0] === grass ? -1 : q[0] === grass ? 1 : q[1] - p[1] || p[0] - q[0]))
        .slice(0, 4)
        .map(([l]) => l);
      while (picked.length < 4) picked.push(grass);
      const layers = picked as [number, number, number, number];
      const base = mesh.positions.length / 3;
      for (const { ga, gb, mix } of corners) {
        const x = xs[ga] ?? 0;
        const z = zs[gb] ?? 0;
        const y = at(ga, gb);
        mesh.positions.push(x, y, z);
        mesh.normals.push(...normal(ga, gb));
        mesh.uvs.push(x, z);
        const tone = shoreShade(y, shape.surface(x, z));
        mesh.colors.push(tone, tone, tone);
        mesh.layers.push(...layers);
        const w = layers.map((l, k) => (k === 0 || layers.indexOf(l) !== k ? 0 : (mix.get(l) ?? 0)));
        w[0] = Math.max(0, 1 - w.reduce((sum, v) => sum + v, 0));
        mesh.weights.push(...w);
      }
      mesh.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      mesh.quads.top++;
    }
  return mesh;
}
