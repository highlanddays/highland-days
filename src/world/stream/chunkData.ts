import { TERRAIN_PIECE } from '../../config/graphics';
import { WORLD_SKIRT } from '../../config/world';
import { buildBeds } from '../map/bed';
import { isBlocked, onStructure, type AreaData } from '../map/logic';
import { buildTerrain, buildWater, type TerrainMesh, type TileRegion, type WaterMesh } from '../map/terrain';
import {
  obstacle,
  scatterFlowers,
  scatterLilies,
  scatterReeds,
  scatterRocks,
  type Flower,
  type Lily,
  type Reed,
  type Region,
  type Rock,
} from '../nature/decor';
import { FLOWERS, LILIES } from '../../config/world';
import type { ChunkBytes } from '../vector/pack';
import { flowField, type FlowField } from '../water/flow';

export type Indices = Uint16Array | Uint32Array;

export interface GroundArrays {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  layers: Float32Array;
  weights: Float32Array;
  indices: Indices;
}

export interface WaterArrays {
  positions: Float32Array;
  uvs: Float32Array;
  flows: Float32Array;
  depths: Float32Array;
  seas: Float32Array;
  indices: Indices;
}

export interface DecorData {
  flowers: Flower[];
  rocks: Rock[];
  reeds: Reed[];
  lilies: Lily[];
}

export interface PartData {
  pieces: GroundArrays[];
  beds: GroundArrays | null;
  water: WaterArrays | null;
  decor: DecorData | null;
}

export function terrainPieces(region?: TileRegion, size: number = TERRAIN_PIECE): (TileRegion | undefined)[] {
  if (!region) return [undefined];
  const out: TileRegion[] = [];
  for (let y0 = region.y0; y0 < region.y1; y0 += size)
    for (let x0 = region.x0; x0 < region.x1; x0 += size)
      out.push({ x0, y0, x1: Math.min(region.x1, x0 + size), y1: Math.min(region.y1, y0 + size) });
  return out;
}

export const chunkRegion = (cx: number, cz: number, size: number): TileRegion => ({
  x0: cx * size,
  y0: cz * size,
  x1: (cx + 1) * size,
  y1: (cz + 1) * size,
});

export const metersOf = (region?: TileRegion): Region | undefined =>
  region ? { x0: region.x0, z0: region.y0, x1: region.x1, z1: region.y1 } : undefined;

export function packIndices(indices: readonly number[]): Indices {
  let max = 0;
  for (const i of indices) if (i > max) max = i;
  return max < 65536 ? Uint16Array.from(indices) : Uint32Array.from(indices);
}

export const packGround = (m: TerrainMesh): GroundArrays => ({
  positions: Float32Array.from(m.positions),
  normals: Float32Array.from(m.normals),
  uvs: Float32Array.from(m.uvs),
  colors: Float32Array.from(m.colors),
  layers: Float32Array.from(m.layers),
  weights: Float32Array.from(m.weights),
  indices: packIndices(m.indices),
});

export const packWater = (m: WaterMesh): WaterArrays => ({
  positions: Float32Array.from(m.positions),
  uvs: Float32Array.from(m.uvs),
  flows: Float32Array.from(m.flows),
  depths: Float32Array.from(m.depths),
  seas: Float32Array.from(m.seas),
  indices: packIndices(m.indices),
});

export function partData(
  area: AreaData,
  region: TileRegion | undefined,
  rock: number,
  field: FlowField = flowField(area, {}, region),
): PartData {
  const pieces = terrainPieces(region).map((piece) => packGround(buildTerrain(area, piece, rock)));
  const bedMesh = buildBeds(area, undefined, region);
  const beds = bedMesh.indices.length > 0 ? packGround(bedMesh) : null;
  const meters = metersOf(region);
  let decor: DecorData | null = null;
  if (area.settings.interior !== true) {
    const blocked = (x: number, z: number) => isBlocked(area, x, z) || onStructure(area, x, z);
    const solid = (x: number, z: number) => obstacle(area, x, z);
    decor = {
      flowers: scatterFlowers(area, blocked, FLOWERS, meters),
      rocks: scatterRocks(area, blocked, undefined, meters),
      reeds: scatterReeds(area, solid, undefined, meters),
      lilies: scatterLilies(area, solid, LILIES, field, meters),
    };
  }
  const margin = area.settings.interior === true || region || area.settings.sea === true ? 0 : WORLD_SKIRT;
  const waterMesh = buildWater(area, margin, field, region);
  return { pieces, beds, water: waterMesh.indices.length > 0 ? packWater(waterMesh) : null, decor };
}

export function transferList(data: PartData): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  const add = (arrays: Record<string, ArrayBufferView>) => {
    for (const a of Object.values(arrays)) out.push(a.buffer as ArrayBuffer);
  };
  for (const p of data.pieces) add({ ...p });
  if (data.beds) add({ ...data.beds });
  if (data.water) add({ ...data.water });
  return out;
}

export interface BuildJob {
  id: string;
  cx: number;
  cz: number;
  size: number;
  rock: number;
}

export type WorkerRequest =
  | { type: 'open'; id: string; index: unknown }
  | { type: 'chunk'; id: string; data: ChunkBytes }
  | { type: 'drop'; id: string; cx: number; cz: number }
  | { type: 'build'; job: number; build: BuildJob };

export type WorkerReply = { type: 'built'; job: number; data: PartData } | { type: 'failed'; job: number; message: string };
