import { WORLD_VECTOR } from '../../config/world';
import type { Heightfield } from '../map/height';
import { forgetGround, type AreaData, type MapObject } from '../map/logic';
import { CellPages, flat, type Cells } from '../map/pages';
import { fromBase64 } from './codec';
import type { ChunkBytes } from './pack';
import { bakedAreaSchema, streamIndexSchema, type StreamIndex } from './schema';
import { joinBaked, paste, planes, spanOf } from './stream';

export interface LoadedArea {
  area: AreaData;
  ledges: Cells<Uint8Array>;
  flow: Float32Array;
  field: Heightfield;
  splat: Cells<Uint8Array>;
  sea: Uint8Array;
}

interface Patch {
  cx: number;
  cz: number;
  cols: number;
  rows: number;
}

function writeCells(
  data: Cells<Float32Array>,
  splat: Cells<Uint8Array>,
  cols: number,
  per: number,
  c: Patch,
  h: Float32Array,
  s: Uint8Array,
): void {
  if (data instanceof CellPages && splat instanceof CellPages) {
    data.write(c.cx, c.cz, h, c.cols + 1, c.rows + 1);
    splat.write(c.cx, c.cz, s, c.cols + 1, c.rows + 1);
    return;
  }
  const d = flat(data);
  const sp = flat(splat);
  for (let j = 0; j <= c.rows; j++)
    for (let i = 0; i <= c.cols; i++) {
      const dst = (c.cz * per + j) * (cols + 1) + c.cx * per + i;
      const src = j * (c.cols + 1) + i;
      d[dst] = h[src] ?? 0;
      sp.set(s.subarray(src * 3, src * 3 + 3), dst * 3);
    }
}

export function loadBaked(input: unknown, paged = false): { loaded: LoadedArea | null; issues: string[] } {
  const parsed = bakedAreaSchema.safeParse(input);
  if (!parsed.success) return { loaded: null, issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const b = parsed.data;
  const cols = Math.round(b.width / b.cell);
  const rows = Math.round(b.height / b.cell);
  const per = Math.round(b.chunk / b.cell);
  const shape = (depth: number, vertex: boolean) => ({ cols, rows, per, depth, vertex });
  const data: Cells<Float32Array> = paged
    ? new CellPages(shape(1, true), (n) => new Float32Array(n))
    : new Float32Array((cols + 1) * (rows + 1));
  const splat: Cells<Uint8Array> = paged
    ? new CellPages(shape(3, true), (n) => new Uint8Array(n))
    : new Uint8Array((cols + 1) * (rows + 1) * 3);
  for (const c of b.chunks)
    writeCells(data, splat, cols, per, c, new Float32Array(fromBase64(c.heights).slice().buffer), fromBase64(c.splat));
  const terrain = Array.from(fromBase64(b.grid.terrain), (k) => b.layers[k] ?? 'grass');
  const heights = Array.from(new Int8Array(fromBase64(b.grid.levels).buffer));
  const farmable = Array.from(fromBase64(b.grid.farmable), (v) => v === 1);
  const ledges: Cells<Uint8Array> = paged ? new CellPages(shape(1, false), (n) => new Uint8Array(n)) : fromBase64(b.grid.ledges);
  const flow = Float32Array.from(new Int8Array(fromBase64(b.grid.flow).buffer), (v) => v / WORLD_VECTOR.river.flowScale);
  const sea = fromBase64(b.grid.sea);
  const issues: string[] = [];
  if (terrain.length !== b.width * b.height) issues.push(`grid logika harus ${String(b.width * b.height)} petak`);
  if (!(ledges instanceof CellPages) && ledges.length !== cols * rows) issues.push(`pita tebing harus ${String(cols * rows)} sel`);
  if (sea.length !== b.width * b.height) issues.push(`laut harus ${String(b.width * b.height)} petak`);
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
  };
  return { loaded: issues.length === 0 ? { area, ledges, flow, sea, field: { cols, rows, cell: b.cell, data }, splat } : null, issues };
}

export function readBaked(input: unknown, paged = false): { area: AreaData | null; issues: string[] } {
  const { loaded, issues } = loadBaked(input, paged);
  return {
    area: loaded
      ? { ...loaded.area, field: loaded.field, splat: loaded.splat, ledges: loaded.ledges, flow: loaded.flow, sea: loaded.sea }
      : null,
    issues,
  };
}

export interface StreamedArea {
  area: AreaData;
  index: StreamIndex;
  loaded: Set<string>;
}

export function openStream(input: unknown): { stream: StreamedArea | null; issues: string[] } {
  const parsed = streamIndexSchema.safeParse(input);
  if (!parsed.success) return { stream: null, issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const index = parsed.data;
  const grass = Math.max(0, index.layers.indexOf('grass'));
  const { area, issues } = readBaked(joinBaked(index, [], { terrain: grass }, ['ledges']), true);
  return { stream: area ? { area, index, loaded: new Set() } : null, issues };
}

export function applyChunk(stream: StreamedArea, c: ChunkBytes): string {
  const { area, index } = stream;
  const p = planes(index);
  const span = (k: keyof typeof p) => spanOf(p[k], index.chunk, c.cx, c.cz);
  const t = span('terrain');
  const terrain = c.grid.terrain;
  const levels = new Int8Array(c.grid.levels.buffer, c.grid.levels.byteOffset, c.grid.levels.byteLength);
  const farm = c.grid.farmable;
  const flow = new Int8Array(c.grid.flow.buffer, c.grid.flow.byteOffset, c.grid.flow.byteLength);
  for (let j = 0; j < t.h; j++)
    for (let i = 0; i < t.w; i++) {
      const src = j * t.w + i;
      const dst = (t.y0 + j) * index.width + t.x0 + i;
      area.terrain[dst] = index.layers[terrain[src] ?? 0] ?? 'grass';
      area.heights[dst] = levels[src] ?? 0;
      area.farmable[dst] = farm[src] === 1;
      if (area.flow) {
        area.flow[dst * 2] = (flow[src * 2] ?? 0) / WORLD_VECTOR.river.flowScale;
        area.flow[dst * 2 + 1] = (flow[src * 2 + 1] ?? 0) / WORLD_VECTOR.river.flowScale;
      }
    }
  if (area.ledges instanceof CellPages) {
    const l = span('ledges');
    area.ledges.write(c.cx, c.cz, c.grid.ledges, l.w, l.h);
  } else if (area.ledges) paste(area.ledges, p.ledges, span('ledges'), c.grid.ledges);
  if (area.sea) paste(area.sea, p.sea, t, c.grid.sea);
  const field = area.field;
  if (field && area.splat) writeCells(field.data, area.splat, field.cols, Math.round(index.chunk / index.cell), c, c.heights, c.splat);
  forgetGround(area);
  const key = `${String(c.cx)}:${String(c.cz)}`;
  stream.loaded.add(key);
  return key;
}

export function dropChunk(stream: StreamedArea, cx: number, cz: number): void {
  const { area } = stream;
  for (const cells of [area.field?.data, area.splat, area.ledges]) if (cells instanceof CellPages) cells.drop(cx, cz);
  stream.loaded.delete(`${String(cx)}:${String(cz)}`);
  forgetGround(area);
}

export function streamBytes(stream: StreamedArea): number {
  const { area } = stream;
  let sum = 0;
  for (const cells of [area.field?.data, area.splat, area.ledges])
    if (cells) sum += cells instanceof CellPages ? cells.bytes : cells.byteLength;
  return sum;
}
