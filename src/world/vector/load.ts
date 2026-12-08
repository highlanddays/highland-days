import { WORLD_VECTOR } from '../../config/world';
import type { Heightfield } from '../map/height';
import type { AreaData, MapObject } from '../map/logic';
import { fromBase64 } from './codec';
import { bakedAreaSchema, streamChunkSchema, streamIndexSchema } from './schema';
import { chunkFile, joinBaked } from './stream';

export interface LoadedArea {
  area: AreaData;
  ledges: Uint8Array;
  flow: Float32Array;
  field: Heightfield;
  splat: Uint8Array;
}

export function loadBaked(input: unknown): { loaded: LoadedArea | null; issues: string[] } {
  const parsed = bakedAreaSchema.safeParse(input);
  if (!parsed.success) return { loaded: null, issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const b = parsed.data;
  const cols = Math.round(b.width / b.cell);
  const rows = Math.round(b.height / b.cell);
  const per = Math.round(b.chunk / b.cell);
  const data = new Float32Array((cols + 1) * (rows + 1));
  const splat = new Uint8Array(data.length * 3);
  for (const c of b.chunks) {
    const h = new Float32Array(fromBase64(c.heights).slice().buffer);
    const s = fromBase64(c.splat);
    for (let j = 0; j <= c.rows; j++)
      for (let i = 0; i <= c.cols; i++) {
        const dst = (c.cz * per + j) * (cols + 1) + c.cx * per + i;
        const src = j * (c.cols + 1) + i;
        data[dst] = h[src] ?? 0;
        splat.set(s.subarray(src * 3, src * 3 + 3), dst * 3);
      }
  }
  const terrain = Array.from(fromBase64(b.grid.terrain), (k) => b.layers[k] ?? 'grass');
  const heights = Array.from(new Int8Array(fromBase64(b.grid.levels).buffer));
  const farmable = Array.from(fromBase64(b.grid.farmable), (v) => v === 1);
  const ledges = fromBase64(b.grid.ledges);
  const flow = Float32Array.from(new Int8Array(fromBase64(b.grid.flow).buffer), (v) => v / WORLD_VECTOR.river.flowScale);
  const issues: string[] = [];
  if (terrain.length !== b.width * b.height) issues.push(`grid logika harus ${String(b.width * b.height)} petak`);
  if (ledges.length !== cols * rows) issues.push(`pita tebing harus ${String(cols * rows)} sel`);
  if (flow.length !== b.width * b.height * 2) issues.push(`arus air harus ${String(b.width * b.height)} petak × 2`);
  const objects = b.objects as MapObject[];
  const spawns: AreaData['spawns'] = {};
  for (const o of objects.filter((x) => x.kind === 'spawn')) spawns[String(o.props.id)] = { x: o.x + o.w / 2, y: o.y + o.h / 2 };
  const area: AreaData = {
    id: b.id,
    width: b.width,
    height: b.height,
    terrain,
    heights,
    farmable,
    collisions: b.collisions,
    objects,
    spawns,
    settings: b.settings,
    tileset: { image: '', columns: 1, rows: 1, terrainTiles: {} },
  };
  return { loaded: issues.length === 0 ? { area, ledges, flow, field: { cols, rows, cell: b.cell, data }, splat } : null, issues };
}

export function readBaked(input: unknown): { area: AreaData | null; issues: string[] } {
  const { loaded, issues } = loadBaked(input);
  return {
    area: loaded ? { ...loaded.area, field: loaded.field, splat: loaded.splat, ledges: loaded.ledges, flow: loaded.flow } : null,
    issues,
  };
}

export async function fetchBaked(input: unknown, chunk: (file: string) => Promise<unknown>): Promise<unknown> {
  const index = streamIndexSchema.safeParse(input);
  if (!index.success) return input;
  const { id, chunks } = index.data;
  const parts = await Promise.all(chunks.map(async (c) => streamChunkSchema.parse(await chunk(chunkFile(id, c.cx, c.cz)))));
  return joinBaked(index.data, parts);
}
