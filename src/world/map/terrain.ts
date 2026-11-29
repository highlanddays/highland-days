import { ATLAS_INSET, HEIGHT_STEP, TERRAIN_LOOK, TERRAIN_SHAPE, WATER } from '../../config/world';
import { cornerMix, layerIndex, quadBlend, solidBlend } from './blend';
import { elevation, heightfieldOf, tileIndex, tileLevel, type AreaData } from './logic';
import { normalAt, sampleAt } from './height';
import { exitRect, riverExits } from '../water/logic';
import { cornerFlow, flowAt, flowField, type FlowField } from '../water/flow';

export interface TerrainMesh {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  layers: number[];
  weights: number[];
  indices: number[];
  quads: { top: number; rock: number };
}

type Area = Pick<AreaData, 'width' | 'height' | 'heights' | 'terrain' | 'tileset' | 'objects'>;

export function tileHash(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function atlasRect(tileset: Area['tileset'], tile: number, fraction = 1): [number, number, number, number] {
  const col = tile % tileset.columns;
  const row = Math.floor(tile / tileset.columns);
  const u0 = (col + ATLAS_INSET) / tileset.columns;
  const u1 = (col + 1 - ATLAS_INSET) / tileset.columns;
  const vTop = 1 - (row + ATLAS_INSET) / tileset.rows;
  const vBottom = 1 - (row + ATLAS_INSET + (1 - 2 * ATLAS_INSET) * fraction) / tileset.rows;
  return [u0, u1, vTop, vBottom];
}

type Weights = [number, number, number, number];

const lerpWeights = (w: Weights[], u: number, v: number): Weights => {
  const [a, b, c, d] = [w[0] ?? [1, 0, 0, 0], w[1] ?? [1, 0, 0, 0], w[2] ?? [1, 0, 0, 0], w[3] ?? [1, 0, 0, 0]];
  return a.map((_, k) => {
    const left = (a[k] ?? 0) * (1 - v) + (b[k] ?? 0) * v;
    const right = (d[k] ?? 0) * (1 - v) + (c[k] ?? 0) * v;
    return left * (1 - u) + right * u;
  }) as Weights;
};

export function buildTerrain(area: Area): TerrainMesh {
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
  const blendArea = {
    width: area.width,
    height: area.height,
    terrain: area.terrain,
    level: (x: number, y: number) => tileLevel(area, x, y),
  };
  const hf = heightfieldOf(area);
  const per = Math.round(1 / hf.cell);
  const rock = solidBlend(layerIndex('cliff'), 4);
  for (let y = 0; y < area.height; y++)
    for (let x = 0; x < area.width; x++) {
      const terrain = area.terrain[tileIndex(area, x, y)] ?? 'grass';
      const tile = quadBlend(
        (
          [
            [x, y],
            [x, y + 1],
            [x + 1, y + 1],
            [x + 1, y],
          ] as const
        ).map(([cx, cy]) => cornerMix(blendArea, x, y, cx, cy)),
        layerIndex(terrain),
      );
      const shade = 1 + (tileHash(x, y, 1) - 0.5) * 2 * TERRAIN_LOOK.jitter;
      for (let sj = 0; sj < per; sj++)
        for (let si = 0; si < per; si++) {
          const i0 = x * per + si;
          const j0 = y * per + sj;
          const corners = [
            [i0, j0],
            [i0, j0 + 1],
            [i0 + 1, j0 + 1],
            [i0 + 1, j0],
          ] as const;
          const normals = corners.map(([i, j]) => normalAt(hf, i, j));
          const hs = corners.map(([i, j]) => sampleAt(hf, i, j));
          const steep = (Math.max(...hs) - Math.min(...hs)) / hf.cell > TERRAIN_SHAPE.rockGrade;
          const base = mesh.positions.length / 3;
          corners.forEach(([i, j], k) => {
            const px = i * hf.cell;
            const pz = j * hf.cell;
            mesh.positions.push(px, hs[k] ?? 0, pz);
            mesh.normals.push(...(normals[k] ?? [0, 1, 0]));
            mesh.uvs.push(px, pz);
            mesh.colors.push(shade, shade, shade);
            mesh.layers.push(...(steep ? rock.layers : tile.layers));
            mesh.weights.push(...(steep ? [1, 0, 0, 0] : lerpWeights(tile.weights, px - x, pz - y)));
          });
          mesh.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
          if (steep) mesh.quads.rock++;
          else mesh.quads.top++;
        }
    }
  return mesh;
}

export interface WaterMesh {
  positions: number[];
  uvs: number[];
  flows: number[];
  indices: number[];
}

export function buildWater(
  area: Pick<AreaData, 'width' | 'height' | 'terrain' | 'heights'>,
  margin = 0,
  field: FlowField = flowField(area),
): WaterMesh {
  const mesh: WaterMesh = { positions: [], uvs: [], flows: [], indices: [] };
  const corners = (x0: number, z0: number, x1: number, z1: number) =>
    [
      [x0, z0],
      [x0, z1],
      [x1, z1],
      [x1, z0],
    ] as const;
  const push = (x: number, y: number, z: number, flow: { x: number; z: number }) => {
    mesh.positions.push(x, y, z);
    mesh.uvs.push(x, -z);
    mesh.flows.push(flow.x, flow.z);
  };
  const close = (base: number) => mesh.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  if (margin > 0)
    for (const e of riverExits(area)) {
      const r = exitRect(e, area, margin);
      const base = mesh.positions.length / 3;
      const inner = (n: number, lo: number, span: number) => Math.min(lo + span - 0.5, Math.max(lo + 0.5, n));
      for (const [cx, cz] of corners(r.x, r.z, r.x + r.w, r.z + r.d))
        push(cx, WATER.surface, cz, flowAt(field, inner(cx, r.x, r.w), inner(cz, r.z, r.d)));
      close(base);
    }
  for (let y = 0; y < area.height; y++)
    for (let x = 0; x < area.width; x++) {
      if (area.terrain[tileIndex(area, x, y)] !== 'water') continue;
      const surface = (area.heights[tileIndex(area, x, y)] ?? 0) * HEIGHT_STEP + WATER.surface;
      const base = mesh.positions.length / 3;
      for (const [cx, cy] of corners(x, y, x + 1, y + 1)) push(cx, surface, cy, cornerFlow(field, x, y, cx, cy));
      close(base);
    }
  return mesh;
}

export interface Tuft {
  x: number;
  y: number;
  z: number;
  turn: number;
  scale: number;
}

export function scatterTufts(
  area: Pick<AreaData, 'width' | 'height' | 'terrain' | 'heights' | 'objects'>,
  blocked: (x: number, y: number) => boolean,
  density: number = TERRAIN_LOOK.tuftDensity,
): Tuft[] {
  const tufts: Tuft[] = [];
  for (let y = 0; y < area.height; y++)
    for (let x = 0; x < area.width; x++) {
      const terrain = area.terrain[tileIndex(area, x, y)];
      if (terrain !== 'grass' && terrain !== 'grass_flowers') continue;
      const count = Math.floor(tileHash(x, y, 3) * density * 3);
      for (let i = 0; i < count; i++) {
        const tx = x + 0.15 + tileHash(x, y, 10 + i) * 0.7;
        const ty = y + 0.15 + tileHash(x, y, 20 + i) * 0.7;
        if (blocked(tx, ty)) continue;
        tufts.push({
          x: tx,
          y: elevation(area, tx, ty),
          z: ty,
          turn: tileHash(x, y, 30 + i) * Math.PI,
          scale: 0.7 + tileHash(x, y, 40 + i) * 0.6,
        });
      }
    }
  return tufts;
}
